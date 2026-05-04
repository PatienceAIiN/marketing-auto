const emailService = require('../services/email.service');
const socketService = require('../services/socket.service');

function initEmailWorker(queue) {
  queue.process('send_email', async (job) => {
    const { to, subject, bodyHtml, bodyText, from, leadId, campaignId } = job.data;
    console.log(`[EmailWorker] Sending email to: ${to}`);

    const result = await emailService.sendEmail({ to, subject, bodyHtml, bodyText, from, leadId, campaignId });
    socketService.emitEmailSent({ to, subject, status: 'sent' });
    return result;
  });

  queue.process('process_scheduled', async (job) => {
    console.log('[EmailWorker] Processing scheduled emails');
    const results = await emailService.processScheduledEmails();
    console.log(`[EmailWorker] Processed ${results.length} scheduled emails`);
    return results;
  });

  queue.on('completed', (job) => {
    console.log(`[EmailWorker] Job ${job.id} completed`);
  });

  queue.on('failed', (job, err) => {
    console.error(`[EmailWorker] Job ${job.id} failed:`, err.message);
  });

  console.log('[EmailWorker] Email worker initialized');
}

module.exports = { initEmailWorker };
