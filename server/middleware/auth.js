import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import db from '../database/db.js';
import { fail } from '../utils/response.js';

export const SESSION_COOKIE_NAME = 'mandilens_session';

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    data: null,
    message: 'Too many authentication attempts. Please wait a few minutes and try again.',
  },
});

export function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(`
    INSERT INTO sessions (token, user_id, expires_at)
    VALUES (?, ?, ?)
  `).run(token, userId, expiresAt);
  return { token, expiresAt };
}

export function setSessionCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
}

export function attachUser(req, _res, next) {
  const token = req.cookies?.[SESSION_COOKIE_NAME] || req.headers['x-session-token'];
  if (!token) {
    req.user = null;
    return next();
  }

  const row = db.prepare(`
    SELECT u.id, u.display_name, u.phone, u.village, u.district, u.state, u.preferred_language, u.role, u.is_demo, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);

  if (!row || new Date(row.expires_at).getTime() < Date.now()) {
    if (row) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    }
    req.user = null;
    return next();
  }

  req.user = {
    id: row.id,
    display_name: row.display_name,
    phone: row.phone,
    village: row.village,
    district: row.district,
    state: row.state,
    preferred_language: row.preferred_language,
    role: row.role,
    is_demo: Boolean(row.is_demo),
  };
  req.sessionToken = token;
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return fail(res, 'Please sign in first to perform this action.', 401);
  }
  next();
}
