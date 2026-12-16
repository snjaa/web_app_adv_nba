import {createHmac, randomBytes} from 'node:crypto';
import {usernameKey} from '../../frontend/js/core/signup-rules.js';

const sessions = 'https://api.verify.mn/sessions';
const invalid = {status:400,error:'Verification expired or details changed. Start a new verification.'};
const unavailable = {status:503,error:'Phone verification is temporarily unavailable. Please try again later.'};

async function createSession(phone,key) {
  for (let attempt=0; attempt<3; attempt++) {
    const text = randomBytes(4).toString('hex').toUpperCase();
    const response = await fetch(sessions,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({phone,text}),
    });
    if (response.status===409) continue;
    if (response.status!==201) {
      console.warn('Verify.mn session creation failed',response.status);
      return null;
    }
    const data = await response.json();
    const expiresAt = Date.parse(data.expiresAt);
    if (typeof data.sessionId !== 'string' || !/^[a-z0-9-]{1,128}$/i.test(data.sessionId) ||
        !/^\d{4,8}$/.test(data.shortcode) || data.text!==text || data.phone!==phone ||
        !(expiresAt>Date.now())) return null;
    return {sessionId:data.sessionId,shortcode:String(data.shortcode),text,expiresAt};
  }
  return null;
}

export async function signupSMS(body,key,db,exists) {
  if (!/^\+976\d{8}$/.test(body.phone))
    return {status:400,error:'Verification requires an 8-digit Mongolian mobile number (+976).'};
  if (!key) return unavailable;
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
    // Only a status read by the server from Verify.mn can authorize signup.
    try {
      const response = await fetch(sessions+'/'+encodeURIComponent(stored.session_id),{
        redirect:'error',signal:AbortSignal.timeout(8000),headers:{'Cache-Control':'no-cache'},
      });
      if (response.status===404) return invalid;
      if (!response.ok) return unavailable;
      const {status} = await response.json();
      if (status==='PENDING') return {status:409,error:'Waiting for your SMS. Check again in a few seconds.'};
      if (status!=='VERIFIED') return invalid;
    } catch { return unavailable; }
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
  catch { return unavailable; }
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
