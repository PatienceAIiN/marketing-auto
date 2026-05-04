const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const { query } = require('../db/pool');
const { generateTokens, verifyRefreshToken, hashPassword, comparePassword } = require('../utils/crypto');
const { authenticate } = require('../middleware/auth.middleware');
const { success, badRequest, unauthorized, error } = require('../utils/response');
const { logActivity } = require('../middleware/logger.middleware');

// POST /api/auth/login
router.post('/login',
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return badRequest(res, 'Validation failed', errors.array());
    }

    try {
      const { email, password } = req.body;

      const { rows } = await query(
        `SELECT * FROM users WHERE email = $1 AND is_active = TRUE`,
        [email]
      );

      if (rows.length === 0) {
        return unauthorized(res, 'Invalid email or password');
      }

      const user = rows[0];
      const passwordValid = await comparePassword(password, user.password_hash);

      if (!passwordValid) {
        await logActivity({
          entityType: 'user',
          entityId: user.id,
          action: 'LOGIN_FAILED',
          actorType: 'user',
          actorId: user.id,
          details: { email, reason: 'invalid_password' },
          ipAddress: req.ip,
          level: 'warn',
        });
        return unauthorized(res, 'Invalid email or password');
      }

      const payload = {
        id: user.id,
        email: user.email,
        role: user.role,
        name: user.full_name,
      };

      const { accessToken, refreshToken } = generateTokens(payload);

      await query(
        `UPDATE users SET last_login_at = NOW() WHERE id = $1`,
        [user.id]
      );

      // Set httpOnly cookies
      res.cookie('accessToken', accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 15 * 60 * 1000, // 15 minutes
      });

      res.cookie('refreshToken', refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      });

      await logActivity({
        entityType: 'user',
        entityId: user.id,
        action: 'LOGIN_SUCCESS',
        actorType: 'user',
        actorId: user.id,
        details: { email },
        ipAddress: req.ip,
        level: 'info',
      });

      return success(res, {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.full_name,
          role: user.role,
          avatarUrl: user.avatar_url,
        },
        accessToken,
        refreshToken,
      }, 'Login successful');

    } catch (err) {
      console.error('Login error:', err);
      return error(res, 'Login failed', 500, err.message);
    }
  }
);

// POST /api/auth/refresh
router.post('/refresh', async (req, res) => {
  try {
    const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

    if (!refreshToken) {
      return unauthorized(res, 'Refresh token required');
    }

    const decoded = verifyRefreshToken(refreshToken);

    const { rows } = await query(
      `SELECT * FROM users WHERE id = $1 AND is_active = TRUE`,
      [decoded.id]
    );

    if (rows.length === 0) {
      return unauthorized(res, 'User not found or inactive');
    }

    const user = rows[0];
    const payload = {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.full_name,
    };

    const { accessToken, refreshToken: newRefreshToken } = generateTokens(payload);

    res.cookie('accessToken', accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 15 * 60 * 1000,
    });

    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return success(res, { accessToken, refreshToken: newRefreshToken }, 'Token refreshed');

  } catch (err) {
    return unauthorized(res, 'Invalid or expired refresh token');
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT id, email, full_name, role, avatar_url, last_login_at, created_at FROM users WHERE id = $1`,
      [req.user.id]
    );

    if (rows.length === 0) {
      return unauthorized(res, 'User not found');
    }

    return success(res, rows[0]);
  } catch (err) {
    return error(res, 'Failed to fetch user', 500, err.message);
  }
});

// POST /api/auth/logout
router.post('/logout', authenticate, async (req, res) => {
  res.clearCookie('accessToken');
  res.clearCookie('refreshToken');

  await logActivity({
    entityType: 'user',
    entityId: req.user.id,
    action: 'LOGOUT',
    actorType: 'user',
    actorId: req.user.id,
    ipAddress: req.ip,
    level: 'info',
  });

  return success(res, null, 'Logged out successfully');
});

// POST /api/auth/change-password
router.post('/change-password',
  authenticate,
  body('currentPassword').notEmpty(),
  body('newPassword').isLength({ min: 8 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return badRequest(res, 'Validation failed', errors.array());
    }

    try {
      const { currentPassword, newPassword } = req.body;
      const { rows } = await query(`SELECT * FROM users WHERE id = $1`, [req.user.id]);
      const user = rows[0];

      const valid = await comparePassword(currentPassword, user.password_hash);
      if (!valid) {
        return unauthorized(res, 'Current password is incorrect');
      }

      const newHash = await hashPassword(newPassword);
      await query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [newHash, req.user.id]);

      return success(res, null, 'Password changed successfully');
    } catch (err) {
      return error(res, 'Failed to change password', 500, err.message);
    }
  }
);

module.exports = router;
