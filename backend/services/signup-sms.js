import {createHmac, randomBytes} from 'node:crypto';
import {usernameKey} from '../../frontend/js/core/signup-rules.js';

const sessions = 'https://api.verify.mn/sessions';
const invalid = {status:400,error:'Verification expired or details changed. Start a new verification.'};
const unavailable = {status:503,error:'Phone verification is temporarily unavailable. Please try again later.'};

// Older workerd versions reject redirect: 'error'. Do not follow redirects
// or forward credentials. Keep the timeout active through JSON parsing.
async function verifyRequest(step, url, options, timeoutMs) {
  let stage = 'setup';
  let timer;
  try {
    const controller = new AbortController();
    timer = setTimeout(() => controller.abort(), timeoutMs);
    stage = 'fetch';
    const response = await fetch(url, {
      ...options,
      redirect: 'manual',
      signal: controller.signal,
    });
    const {status} = response;
    if (step === 'create' && status === 409) return {status};
    if (step !== 'create' && status === 404) return {status};
    if (step === 'phone' && status === 409) return {status};
    if (status !== (step === 'create' ? 201 : 200)) {
      console.warn('Verify.mn', step, 'HTTP', status);
      return null;
    }
    stage = 'parse JSON';
    return {status, data: await response.json()};
  } catch (err) {
    // Avoid logging the URL, key, response body or personal details.
    const type = err?.name || 'Error';
    const hint = /redirect/i.test(err?.message || '') ? 'redirect option' :
      /header/i.test(err?.message || '') ? 'header format' :
      /ssl|tls|certificate/i.test(err?.message || '') ? 'TLS' :
      /dns|resolve/i.test(err?.message || '') ? 'DNS' :
      /abort|timeout/i.test(type) ? 'timeout or abort' : 'request failed';
    console.warn('Verify.mn', step, stage, type, hint);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function createSession(phone,key) {
  for (let attempt=0; attempt<3; attempt++) {
    const text = randomBytes(4).toString('hex').toUpperCase();
    const result = await verifyRequest('create', sessions, {
      method: 'POST',
      headers: {Authorization: 'Bearer ' + key, 'Content-Type': 'application/json'},
      body: JSON.stringify({phone, text}),
    }, 10000);
    if (!result) return null;
    if (result.status === 409) continue;
    const data = result.data || {};
    const expiresAt = Date.parse(data.expiresAt);
    if (typeof data.sessionId !== 'string' || !/^[a-z0-9-]{1,128}$/i.test(data.sessionId) ||
        !/^\d{4,8}$/.test(data.shortcode) || data.text!==text || data.phone!==phone ||
        !(expiresAt>Date.now())) {
      console.warn('Verify.mn create: invalid or expired session response');
      return null;
    }
    return {sessionId:data.sessionId,shortcode:String(data.shortcode),text,expiresAt};
  }
  return null;
}

export async function signupSMS(body,key,db,exists) {
  if (!/^\+976\d{8}$/.test(body.phone))
    return {status:400,error:'Verification requires an 8-digit Mongolian mobile number (+976).'};
  key = typeof key === 'string' ? key.trim() : '';
  if (!key) {
    console.warn('Verify.mn: missing VERIFY_MN_API_KEY');
    return unavailable;
  }
  const email = body.email.trim().toLowerCase();
  const username = usernameKey(body.username);
  if (await exists({email,username,phone:body.phone}))
    return {status:409,error:'That email, username or phone number is already registered.'};
  const hash = (...parts)=>createHmac('sha256',key).update(JSON.stringify(parts)).digest('hex');
  const phoneKey = hash('phone',body.phone);
  const identity = hash('signup',body.phone,email,username,body.password);
  const now = Date.now();
  if (body.action === 'signup') {
    if (typeof body.sessionId !== 'string' || !body.sessionId || body.sessionId.length>128) return invalid;
    const stored = await db.prepare(`
      SELECT session_id FROM signup_verifications
      WHERE phone_key=? AND session_id=? AND identity_hash=? AND expires_at>?
    `).bind(phoneKey,body.sessionId,identity,now).first();
    if (!stored) return invalid;
    // Check only the session bound to this signup in our database.
    const sessionUrl = sessions + '/' + encodeURIComponent(stored.session_id);
    const result = await verifyRequest('check', sessionUrl, {
      headers: {'Cache-Control': 'no-cache, no-store'},
    }, 8000);
    if (!result) return unavailable;
    if (result.status === 404) return invalid;
    if (result.data?.sessionId !== undefined && result.data.sessionId !== stored.session_id) return invalid;
    const status = result.data?.sessionStatus ?? result.data?.status;
    if (status === 'PENDING') return {status:409,error:'Waiting for your SMS. Check again in a few seconds.'};
    if (status !== 'VERIFIED') return invalid;

    // Ask Verify.mn for the verified number before consuming this one-use session.
    const verified = await verifyRequest('phone', sessionUrl + '/phone', {
      method: 'GET',
      cache: 'no-store',
      headers: {Authorization: 'Bearer ' + key, 'Cache-Control': 'no-store'},
    }, 8000);
    if (!verified) return unavailable;
    if (verified.status === 404 || verified.status === 409) return invalid;
    const {sessionId, phone, verifiedAt} = verified.data || {};
    if (sessionId !== stored.session_id || phone !== body.phone.slice(4) ||
        typeof verifiedAt !== 'string' || !Number.isFinite(Date.parse(verifiedAt))) return invalid;

    const used = await db.prepare(`
      DELETE FROM signup_verifications
      WHERE phone_key=? AND session_id=? AND identity_hash=? AND expires_at>?
    `).bind(phoneKey,stored.session_id,identity,Date.now()).run();
    return used.meta.changes===1 ? null : invalid;
  }

  await db.prepare('DELETE FROM signup_verifications WHERE expires_at<=?').bind(now).run();
  const current = await db.prepare('SELECT started_at FROM signup_verifications WHERE phone_key=?').bind(phoneKey).first();
  const wait = {status:429,error:'Wait one minute before starting another verification.'};
  if (current && current.started_at>now-60000) return wait;
  let session;
  try { session = await createSession(body.phone.slice(4),key); }
  catch (err) {
    console.warn('Verify.mn prepare session', err?.name || 'Error');
    return unavailable;
  }
  if (!session) return unavailable;
  const saved = await db.prepare(`
    INSERT INTO signup_verifications (phone_key,session_id,identity_hash,started_at,expires_at)
    VALUES (?,?,?,?,?) ON CONFLICT(phone_key) DO UPDATE SET
      session_id=excluded.session_id,identity_hash=excluded.identity_hash,
      started_at=excluded.started_at,expires_at=excluded.expires_at
    WHERE started_at<=?
  `).bind(phoneKey,session.sessionId,identity,now,session.expiresAt,now-60000).run();
  return saved.meta.changes ? {status:200,session} : wait;
}