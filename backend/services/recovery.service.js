import { validEmail } from '../validators/auth.js';

export async function recoverAccount(body, env, findUser) {
  const checking = body.action === 'verifyCode';
  const invalid = { status: 401, error: 'The code is incorrect or has expired.' };
  if (!validEmail(body.email) || !['sms', 'email'].includes(body.channel)) {
    return { status: 400, error: 'Enter your account email and choose a delivery method.' };
  }
  if (checking && (typeof body.code !== 'string' || !/^\d{4,10}$/.test(body.code))) return invalid;
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID } = env;
  const unavailable = { status: 503, error: 'Code sign-in is temporarily unavailable.' };
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_VERIFY_SERVICE_SID) return unavailable;
  const user = await findUser(body.email.trim().toLowerCase());
  const to = body.channel === 'email' ? user?.email : user?.phone;
  const sent = {
    status: 200,
    message: 'If this account has that contact method, a code will arrive shortly.',
  };
  if (!to) return checking ? invalid : sent;
  const path = checking ? 'VerificationCheck' : 'Verifications';
  try {
    const result = await fetch(
      'https://verify.twilio.com/v2/Services/' +
        encodeURIComponent(TWILIO_VERIFY_SERVICE_SID) +
        '/' +
        path,
      {
        method: 'POST',
        headers: { Authorization: 'Basic ' + btoa(TWILIO_ACCOUNT_SID + ':' + TWILIO_AUTH_TOKEN) },
        body: new URLSearchParams(
          checking ? { To: to, Code: body.code } : { To: to, Channel: body.channel }
        ),
        signal: AbortSignal.timeout(10000),
      }
    );
    if (result.status === 429)
      return { status: 429, error: 'Too many attempts. Please try again later.' };
    if (!result.ok) return checking && [400, 404].includes(result.status) ? invalid : unavailable;
    if (!checking) return sent;
    const data = await result.json();
    return data.status === 'approved' &&
      data.channel === body.channel &&
      data.to?.toLowerCase() === to.toLowerCase()
      ? { status: 200, userId: user.id }
      : invalid;
  } catch {
    return unavailable;
  }
}
