const express = require('express');
const router = express.Router();
const https = require('https');
const http = require('http');
const { URL } = require('url');
const { authenticate } = require('../middleware/auth.middleware');
const { query } = require('../db/pool');
const { success, badRequest, error } = require('../utils/response');
const { logActivity } = require('../middleware/logger.middleware');
const socketService = require('../services/socket.service');

const MAX_PAGES = parseInt(process.env.SCANNER_MAX_PAGES) || 50;
const TIMEOUT_MS = parseInt(process.env.SCANNER_TIMEOUT_MS) || 10000;
const USER_AGENT = process.env.SCANNER_USER_AGENT || 'NEXUS-Scanner/1.0';

// ─── helpers ────────────────────────────────────────────────────────────────

function fetchUrl(rawUrl) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(rawUrl);
    const lib = parsed.protocol === 'https:' ? https : http;
    const req = lib.get(
      rawUrl,
      {
        timeout: TIMEOUT_MS,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml',
        },
        rejectUnauthorized: false, // allow self-signed certs
      },
      (res) => {
        // follow one redirect
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          try {
            const redirectUrl = new URL(res.headers.location, rawUrl).href;
            return resolve({ statusCode: res.statusCode, redirectUrl, body: '', headers: res.headers });
          } catch {
            return reject(new Error(`Bad redirect URL: ${res.headers.location}`));
          }
        }

        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => resolve({ statusCode: res.statusCode, body, headers: res.headers, redirectUrl: null }));
      }
    );
    req.on('timeout', () => { req.destroy(); reject(new Error(`Request timed out after ${TIMEOUT_MS}ms`)); });
    req.on('error', reject);
  });
}

async function fetchWithRedirects(startUrl, maxRedirects = 3) {
  let url = startUrl;
  for (let i = 0; i <= maxRedirects; i++) {
    const result = await fetchUrl(url);
    if (result.redirectUrl) { url = result.redirectUrl; continue; }
    return { ...result, finalUrl: url };
  }
  throw new Error('Too many redirects');
}

function extractLinks(html, baseUrl) {
  const base = new URL(baseUrl);
  const links = new Set();
  const hrefRe = /href=["']([^"'#?]+)["']/gi;
  let m;
  while ((m = hrefRe.exec(html)) !== null) {
    try {
      const abs = new URL(m[1], baseUrl);
      if (abs.hostname === base.hostname && abs.protocol.startsWith('http')) {
        abs.hash = '';
        abs.search = '';
        links.add(abs.href);
      }
    } catch { /* skip */ }
  }
  return [...links];
}

function parseMeta(html, url) {
  const get = (re) => { const m = html.match(re); return m ? m[1].trim() : null; };
  return {
    title:       get(/<title[^>]*>([^<]{1,200})<\/title>/i),
    description: get(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{1,300})["']/i)
                 || get(/<meta[^>]+content=["']([^"']{1,300})["'][^>]+name=["']description["']/i),
    ogTitle:     get(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']{1,200})["']/i),
    ogDescription: get(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']{1,300})["']/i),
    canonical:   get(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i),
    hasContactForm: /<form[^>]*>[\s\S]{0,2000}?(email|contact|message|submit)/i.test(html),
    hasPhone:    /\+?[\d\s\-().]{10,15}/.test(html),
    hasPricing:  /pricing|plans|packages|subscribe|checkout/i.test(html),
    hasBlog:     /blog|article|post|news/i.test(html),
    hasAbout:    /about|team|story|who we are/i.test(html),
    pageCount:   0,
    url,
  };
}

function detectTechStack(headers, html) {
  const stack = [];
  const server = headers['server'] || '';
  const powered = headers['x-powered-by'] || '';

  if (/nginx/i.test(server)) stack.push('Nginx');
  if (/apache/i.test(server)) stack.push('Apache');
  if (/cloudflare/i.test(headers['cf-ray'] || '')) stack.push('Cloudflare');
  if (/express/i.test(powered)) stack.push('Node.js/Express');
  if (/php/i.test(powered) || /wp-content/i.test(html)) stack.push('WordPress');
  if (/shopify/i.test(html)) stack.push('Shopify');
  if (/wix/i.test(html)) stack.push('Wix');
  if (/squarespace/i.test(html)) stack.push('Squarespace');
  if (/next\.js|__NEXT_DATA__/i.test(html)) stack.push('Next.js');
  if (/angular/i.test(html) || /ng-version/i.test(html)) stack.push('Angular');
  if (/react/i.test(html) && /__reactFiber/i.test(html)) stack.push('React');
  if (/gtag|google-analytics|GA_MEASUREMENT/i.test(html)) stack.push('Google Analytics');
  if (/intercom/i.test(html)) stack.push('Intercom');
  if (/hubspot/i.test(html)) stack.push('HubSpot');

  return [...new Set(stack)];
}

// ─── POST /api/website/scan ──────────────────────────────────────────────────

router.post('/scan', authenticate, async (req, res) => {
  const { url: rawUrl } = req.body;

  if (!rawUrl) return badRequest(res, 'URL is required');

  let startUrl;
  try {
    startUrl = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`).href;
  } catch {
    return badRequest(res, `Invalid URL: ${rawUrl}`);
  }

  const scanId = `scan_${Date.now()}`;

  // Emit scan started event to the requesting client
  socketService.emitToAll('website_scan_progress', {
    scanId,
    status: 'started',
    message: `Starting scan of ${startUrl}`,
    progress: 0,
  });

  // Run scan asynchronously so we can stream progress
  runScan(startUrl, scanId, req.user.id).catch(err => {
    console.error('[WebsiteScanner] Scan failed:', err.message);
    socketService.emitToAll('website_scan_progress', {
      scanId,
      status: 'error',
      message: `Scan failed: ${err.message}`,
      progress: 0,
    });
  });

  return success(res, { scanId, status: 'running', url: startUrl }, 'Website scan started');
});

async function runScan(startUrl, scanId, userId) {
  const visited = new Set();
  const queue = [startUrl];
  const pages = [];
  const errors = [];
  let homeMeta = null;
  let techStack = [];

  const emit = (msg, progress) =>
    socketService.emitToAll('website_scan_progress', { scanId, status: 'scanning', message: msg, progress });

  emit(`Connecting to ${new URL(startUrl).hostname}...`, 5);

  while (queue.length > 0 && visited.size < MAX_PAGES) {
    const url = queue.shift();
    if (visited.has(url)) continue;
    visited.add(url);

    const progress = Math.min(90, Math.round((visited.size / Math.min(MAX_PAGES, visited.size + queue.length)) * 85) + 5);
    emit(`Scanning page ${visited.size}: ${url.replace(startUrl, '').slice(0, 60) || '/'}`, progress);

    try {
      const { body, headers, statusCode, finalUrl } = await fetchWithRedirects(url);

      if (statusCode >= 400) {
        errors.push({ url, statusCode, error: `HTTP ${statusCode}` });
        continue;
      }

      const meta = parseMeta(body, finalUrl || url);
      meta.pageCount = visited.size;

      if (!homeMeta) {
        homeMeta = meta;
        techStack = detectTechStack(headers, body);
      }

      pages.push({
        url: finalUrl || url,
        title: meta.title,
        statusCode,
        hasContactForm: meta.hasContactForm,
        wordCount: body.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length,
      });

      // discover more links from this page
      const links = extractLinks(body, finalUrl || url);
      for (const link of links) {
        if (!visited.has(link) && !queue.includes(link)) {
          queue.push(link);
        }
      }

      // small delay to be polite
      await new Promise(r => setTimeout(r, 120));
    } catch (err) {
      errors.push({ url, error: err.message });
    }
  }

  const hostname = new URL(startUrl).hostname;

  const scanResult = {
    scanId,
    url: startUrl,
    hostname,
    scannedAt: new Date().toISOString(),
    pagesFound: pages.length,
    pagesScanned: visited.size,
    errors: errors.length,
    techStack,
    site: {
      title:       homeMeta?.title || hostname,
      description: homeMeta?.description || homeMeta?.ogDescription || null,
      hasContactForm: pages.some(p => p.hasContactForm),
      hasPhone:    homeMeta?.hasPhone || false,
      hasPricing:  homeMeta?.hasPricing || false,
      hasBlog:     homeMeta?.hasBlog || false,
      hasAbout:    homeMeta?.hasAbout || false,
    },
    pages: pages.slice(0, 100),
    summary: buildSummary(pages, techStack, errors, startUrl),
  };

  // Persist to DB
  try {
    await query(
      `UPDATE settings SET value = $1, updated_at = NOW() WHERE category = 'business' AND key = 'website'`,
      [startUrl]
    );
    await query(
      `INSERT INTO settings (category, key, value, label, description, input_type, sort_order)
       VALUES ('business', 'website_scan_result', $1, 'Website Scan Result', 'Last website scan JSON', 'textarea', 99)
       ON CONFLICT (category, key) DO UPDATE SET value = $1, updated_at = NOW()`,
      [JSON.stringify(scanResult)]
    );
  } catch { /* non-fatal */ }

  await logActivity({
    action: 'WEBSITE_SCANNED',
    actorType: 'user',
    actorId: userId,
    details: { url: startUrl, pagesScanned: visited.size, pagesFound: pages.length, techStack },
  });

  socketService.emitToAll('website_scan_complete', {
    scanId,
    status: 'complete',
    message: `✓ Scan complete — ${pages.length} pages found across ${hostname}`,
    progress: 100,
    result: scanResult,
  });
}

function buildSummary(pages, techStack, errors, startUrl) {
  const hostname = new URL(startUrl).hostname;
  const lines = [
    `Scanned ${pages.length} pages on ${hostname}.`,
  ];
  if (techStack.length) lines.push(`Tech stack detected: ${techStack.join(', ')}.`);
  if (pages.some(p => p.hasContactForm)) lines.push('Contact form found — NEXUS can route leads from this form.');
  if (errors.length) lines.push(`${errors.length} pages returned errors (4xx/5xx or unreachable).`);
  return lines.join(' ');
}

// ─── GET /api/website/status ─────────────────────────────────────────────────

router.get('/status', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT key, value FROM settings WHERE category = 'business' AND key IN ('website','website_scan_result')`
    );
    const map = {};
    rows.forEach(r => { map[r.key] = r.value; });

    let scanResult = null;
    try { scanResult = map['website_scan_result'] ? JSON.parse(map['website_scan_result']) : null; } catch { /* */ }

    return success(res, {
      connected: !!map['website'],
      url: map['website'] || null,
      lastScan: scanResult ? { scannedAt: scanResult.scannedAt, pagesScanned: scanResult.pagesScanned, summary: scanResult.summary, techStack: scanResult.techStack } : null,
    });
  } catch (err) {
    return error(res, 'Failed to fetch website status', 500, err.message);
  }
});

// ─── DELETE /api/website/disconnect ──────────────────────────────────────────

router.delete('/disconnect', authenticate, async (req, res) => {
  try {
    await query(
      `UPDATE settings SET value = '' WHERE category = 'business' AND key = 'website'`
    );
    await query(
      `DELETE FROM settings WHERE category = 'business' AND key = 'website_scan_result'`
    );
    await logActivity({ action: 'WEBSITE_DISCONNECTED', actorType: 'user', actorId: req.user.id });
    return success(res, null, 'Website disconnected');
  } catch (err) {
    return error(res, 'Failed to disconnect website', 500, err.message);
  }
});

module.exports = router;
