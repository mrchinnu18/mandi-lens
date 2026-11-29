import express from 'express';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import db from '../database/db.js';
import { ok, fail, logAudit } from '../utils/response.js';
import {
  authRateLimiter,
  createSession,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
} from '../middleware/auth.js';

const router = express.Router();

const rpName = process.env.WEBAUTHN_RP_NAME || 'MandiLens';
const rpID = process.env.WEBAUTHN_RP_ID || 'localhost';
const expectedOrigin = process.env.WEBAUTHN_ORIGIN || 'http://localhost:5173';

function getEffectiveRpId(req) {
  if (process.env.WEBAUTHN_RP_ID && req.hostname === 'localhost') return process.env.WEBAUTHN_RP_ID;
  return req.hostname || rpID;
}

function getAllowedOrigins(req) {
  const origins = new Set([expectedOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173']);
  if (req.headers.origin) origins.add(req.headers.origin);
  return Array.from(origins);
}

router.get('/demo-accounts', (_req, res) => {
  const accounts = db.prepare(`
    SELECT id, display_name, phone, village, district, state, preferred_language, role, is_demo
    FROM users
    WHERE is_demo = 1
    ORDER BY id ASC
  `).all();
  return ok(res, { accounts }, 'Demo accounts loaded');
});

router.post('/register', authRateLimiter, (req, res) => {
  const { display_name, phone, village, district, preferred_language, role } = req.body || {};

  if (!display_name || String(display_name).trim().length < 2) {
    return fail(res, 'Please enter your name (at least 2 characters).', 400);
  }
  const cleanPhone = phone ? String(phone).replace(/\D/g, '') : null;
  if (cleanPhone && cleanPhone.length < 10) {
    return fail(res, 'Please enter a valid 10-digit mobile number.', 400);
  }

  if (cleanPhone) {
    const existing = db.prepare('SELECT id FROM users WHERE phone = ?').get(cleanPhone);
    if (existing) {
      return fail(res, 'An account with this mobile number already exists. Please use Passkey or Demo Login.', 409);
    }
  }

  const allowedLangs = ['en', 'hi', 'mr'];
  const lang = allowedLangs.includes(preferred_language) ? preferred_language : 'en';
  const safeRole = ['FARMER', 'FPO_ADMIN'].includes(role) ? role : 'FARMER';

  const info = db.prepare(`
    INSERT INTO users (display_name, phone, village, district, state, preferred_language, role, is_demo)
    VALUES (?, ?, ?, ?, 'Maharashtra', ?, ?, 0)
  `).run(
    String(display_name).trim(),
    cleanPhone,
    village ? String(village).trim() : 'Niphad',
    district ? String(district).trim() : 'Nashik',
    lang,
    safeRole
  );

  const user = db.prepare(`
    SELECT id, display_name, phone, village, district, state, preferred_language, role, is_demo
    FROM users WHERE id = ?
  `).get(info.lastInsertRowid);

  const { token } = createSession(user.id);
  setSessionCookie(res, token);
  logAudit(db, user.id, 'USER', user.id, 'REGISTER', `Registered user ${user.display_name}`);

  return ok(
    res,
    { user: { ...user, is_demo: Boolean(user.is_demo), hasPasskey: false }, sessionToken: token },
    'Account created successfully',
    201
  );
});

router.post('/demo-login', authRateLimiter, (req, res) => {
  const { userId, phone } = req.body || {};
  let user;

  if (userId) {
    user = db.prepare('SELECT * FROM users WHERE id = ? AND is_demo = 1').get(Number(userId));
  } else if (phone) {
    user = db.prepare('SELECT * FROM users WHERE phone = ? AND is_demo = 1').get(String(phone).trim());
  } else {
    user = db.prepare('SELECT * FROM users WHERE is_demo = 1 ORDER BY id ASC LIMIT 1').get();
  }

  if (!user) {
    return fail(res, 'Selected demo account not found.', 404);
  }

  const { token } = createSession(user.id);
  setSessionCookie(res, token);
  logAudit(db, user.id, 'USER', user.id, 'DEMO_LOGIN', `Demo login as ${user.display_name}`);

  const passkeyCount = db.prepare('SELECT COUNT(*) as count FROM passkey_credentials WHERE user_id = ?').get(user.id).count;

  return ok(
    res,
    {
      user: {
        id: user.id,
        display_name: user.display_name,
        phone: user.phone,
        village: user.village,
        district: user.district,
        state: user.state,
        preferred_language: user.preferred_language,
        role: user.role,
        is_demo: Boolean(user.is_demo),
        hasPasskey: passkeyCount > 0,
      },
      sessionToken: token,
    },
    `Signed in as ${user.display_name} (Demo Mode)`
  );
});

router.post('/passkey/register-options', authRateLimiter, requireAuth, async (req, res) => {
  try {
    const user = req.user;
    const existingCreds = db.prepare('SELECT credential_id, transports FROM passkey_credentials WHERE user_id = ?').all(user.id);

    const options = await generateRegistrationOptions({
      rpName,
      rpID: getEffectiveRpId(req),
      userName: user.phone || `farmer-${user.id}`,
      userDisplayName: user.display_name,
      attestationType: 'none',
      excludeCredentials: existingCreds.map((c) => ({
        id: c.credential_id,
        transports: c.transports ? JSON.parse(c.transports) : undefined,
      })),
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'preferred',
      },
    });

    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    const challengeInfo = db.prepare(`
      INSERT INTO auth_challenges (challenge, user_id, type, expires_at)
      VALUES (?, ?, 'register', ?)
    `).run(options.challenge, user.id, expiresAt);

    return ok(res, { options, challengeId: challengeInfo.lastInsertRowid }, 'Passkey registration options ready');
  } catch (err) {
    return fail(res, 'Could not start passkey setup on this browser/device.', 500);
  }
});

router.post('/passkey/register-verify', authRateLimiter, requireAuth, async (req, res) => {
  try {
    const { response, challengeId } = req.body || {};
    if (!response) return fail(res, 'Missing passkey registration response.', 400);

    const challengeRow = challengeId
      ? db.prepare("SELECT * FROM auth_challenges WHERE id = ? AND user_id = ? AND type = 'register'").get(Number(challengeId), req.user.id)
      : db.prepare("SELECT * FROM auth_challenges WHERE user_id = ? AND type = 'register' ORDER BY id DESC LIMIT 1").get(req.user.id);

    if (!challengeRow || new Date(challengeRow.expires_at).getTime() < Date.now()) {
      return fail(res, 'Passkey registration challenge expired. Please try again.', 400);
    }

    const effectiveRpId = getEffectiveRpId(req);

    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: challengeRow.challenge,
      expectedOrigin: getAllowedOrigins(req),
      expectedRPID: effectiveRpId,
      requireUserVerification: false,
    });

    if (!verification.verified || !verification.registrationInfo) {
      return fail(res, 'Passkey verification failed.', 400);
    }

    const { credential } = verification.registrationInfo;
    const publicKeyB64 = Buffer.from(credential.publicKey).toString('base64url');

    db.prepare(`
      INSERT INTO passkey_credentials (user_id, credential_id, public_key, counter, transports)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      req.user.id,
      credential.id,
      publicKeyB64,
      credential.counter || 0,
      JSON.stringify(credential.transports || [])
    );

    db.prepare('DELETE FROM auth_challenges WHERE id = ?').run(challengeRow.id);
    logAudit(db, req.user.id, 'PASSKEY', req.user.id, 'PASSKEY_REGISTERED', 'Registered device passkey credential');

    return ok(res, { verified: true }, 'Passkey registered for passwordless biometric/PIN login');
  } catch (err) {
    return fail(res, 'Passkey verification could not be completed. Use Demo Login if unsupported on this device.', 400);
  }
});

router.post('/passkey/login-options', authRateLimiter, async (req, res) => {
  try {
    const { phone } = req.body || {};
    let allowCredentials = [];
    let userId = null;

    if (phone) {
      const user = db.prepare('SELECT id FROM users WHERE phone = ?').get(String(phone).replace(/\D/g, ''));
      if (user) {
        userId = user.id;
        const creds = db.prepare('SELECT credential_id, transports FROM passkey_credentials WHERE user_id = ?').all(user.id);
        allowCredentials = creds.map((c) => ({
          id: c.credential_id,
          transports: c.transports ? JSON.parse(c.transports) : undefined,
        }));
      }
    }

    const options = await generateAuthenticationOptions({
      rpID: getEffectiveRpId(req),
      userVerification: 'preferred',
      allowCredentials,
    });

    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    const challengeInfo = db.prepare(`
      INSERT INTO auth_challenges (challenge, user_id, type, expires_at)
      VALUES (?, ?, 'login', ?)
    `).run(options.challenge, userId, expiresAt);

    return ok(res, { options, challengeId: challengeInfo.lastInsertRowid }, 'Passkey login challenge created');
  } catch {
    return fail(res, 'Could not initialize passkey login.', 500);
  }
});

router.post('/passkey/login-verify', authRateLimiter, async (req, res) => {
  try {
    const { response, challengeId } = req.body || {};
    if (!response || !response.id) {
      return fail(res, 'Missing passkey authentication response.', 400);
    }

    const cred = db.prepare('SELECT * FROM passkey_credentials WHERE credential_id = ?').get(response.id);
    if (!cred) {
      return fail(res, 'No registered passkey found for this credential.', 404);
    }

    const challengeRow = challengeId
      ? db.prepare("SELECT * FROM auth_challenges WHERE id = ? AND type = 'login'").get(Number(challengeId))
      : db.prepare("SELECT * FROM auth_challenges WHERE type = 'login' ORDER BY id DESC LIMIT 1").get();

    if (!challengeRow || new Date(challengeRow.expires_at).getTime() < Date.now()) {
      return fail(res, 'Login challenge expired. Please try again.', 400);
    }

    const effectiveRpId = getEffectiveRpId(req);

    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challengeRow.challenge,
      expectedOrigin: getAllowedOrigins(req),
      expectedRPID: effectiveRpId,
      credential: {
        id: cred.credential_id,
        publicKey: new Uint8Array(Buffer.from(cred.public_key, 'base64url')),
        counter: cred.counter,
        transports: cred.transports ? JSON.parse(cred.transports) : undefined,
      },
      requireUserVerification: false,
    });

    if (!verification.verified) {
      return fail(res, 'Passkey sign-in verification failed.', 401);
    }

    db.prepare('UPDATE passkey_credentials SET counter = ? WHERE id = ?').run(
      verification.authenticationInfo.newCounter,
      cred.id
    );
    db.prepare('DELETE FROM auth_challenges WHERE id = ?').run(challengeRow.id);

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(cred.user_id);
    const { token } = createSession(user.id);
    setSessionCookie(res, token);
    logAudit(db, user.id, 'USER', user.id, 'PASSKEY_LOGIN', 'Signed in via WebAuthn passkey');

    return ok(
      res,
      {
        user: {
          id: user.id,
          display_name: user.display_name,
          phone: user.phone,
          village: user.village,
          district: user.district,
          state: user.state,
          preferred_language: user.preferred_language,
          role: user.role,
          is_demo: Boolean(user.is_demo),
          hasPasskey: true,
        },
        sessionToken: token,
      },
      `Welcome back, ${user.display_name}`
    );
  } catch {
    return fail(res, 'Passkey verification failed. Please try Demo Login if your device has no passkey saved.', 401);
  }
});

router.get('/me', (req, res) => {
  if (!req.user) {
    return ok(res, { user: null }, 'Not authenticated');
  }
  const passkeyCount = db.prepare('SELECT COUNT(*) as count FROM passkey_credentials WHERE user_id = ?').get(req.user.id).count;
  return ok(res, { user: { ...req.user, hasPasskey: passkeyCount > 0 } }, 'Authenticated user profile');
});

router.put('/language', requireAuth, (req, res) => {
  const { language } = req.body || {};
  if (!['en', 'hi', 'mr'].includes(language)) {
    return fail(res, 'Unsupported language. Choose en, hi, or mr.', 400);
  }
  db.prepare('UPDATE users SET preferred_language = ? WHERE id = ?').run(language, req.user.id);
  return ok(res, { preferred_language: language }, 'Preferred language updated');
});

router.put('/profile', requireAuth, (req, res) => {
  const { display_name, phone, village, district, preferred_language, role } = req.body || {};

  if (!display_name || String(display_name).trim().length < 2) {
    return fail(res, 'Please enter your name (at least 2 characters).', 400);
  }

  const cleanPhone = phone ? String(phone).replace(/\D/g, '') : null;
  if (cleanPhone && cleanPhone.length < 10) {
    return fail(res, 'Please enter a valid 10-digit mobile number.', 400);
  }

  if (cleanPhone) {
    const existing = db.prepare('SELECT id FROM users WHERE phone = ? AND id != ?').get(cleanPhone, req.user.id);
    if (existing) {
      return fail(res, 'Another account is already using this mobile number.', 409);
    }
  }

  const allowedLangs = ['en', 'hi', 'mr'];
  const lang = allowedLangs.includes(preferred_language) ? preferred_language : req.user.preferred_language || 'en';
  const safeRole = ['FARMER', 'FPO_ADMIN'].includes(role) ? role : req.user.role || 'FARMER';
  const safeVillage = village && String(village).trim() ? String(village).trim() : req.user.village || 'Niphad';
  const safeDistrict = district && String(district).trim() ? String(district).trim() : req.user.district || 'Nashik';

  db.prepare(`
    UPDATE users
    SET display_name = ?, phone = ?, village = ?, district = ?, preferred_language = ?, role = ?
    WHERE id = ?
  `).run(String(display_name).trim(), cleanPhone, safeVillage, safeDistrict, lang, safeRole, req.user.id);

  const updated = db.prepare(`
    SELECT id, display_name, phone, village, district, state, preferred_language, role, is_demo
    FROM users WHERE id = ?
  `).get(req.user.id);

  const passkeyCount = db.prepare('SELECT COUNT(*) as count FROM passkey_credentials WHERE user_id = ?').get(req.user.id).count;
  logAudit(db, req.user.id, 'USER', req.user.id, 'UPDATE_PROFILE', `Updated profile for ${updated.display_name}`);

  return ok(
    res,
    { user: { ...updated, is_demo: Boolean(updated.is_demo), hasPasskey: passkeyCount > 0 } },
    'Profile saved successfully'
  );
});

router.post('/logout', (req, res) => {
  if (req.sessionToken) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(req.sessionToken);
  }
  clearSessionCookie(res);
  return ok(res, {}, 'Logged out successfully');
});

export default router;
