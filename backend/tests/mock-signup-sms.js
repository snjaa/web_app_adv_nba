// Loaded only in the isolated Node test servers.
import assert from 'node:assert/strict';
process.env.VERIFY_MN_API_KEY = 'test';
const sessions = new Map();
globalThis.fetch = async (url, options) => {
  if (url === 'https://api.verify.mn/sessions') {
    assert.equal(options.method, 'POST');
    const { phone, text } = JSON.parse(options.body);
    const sessionId = crypto.randomUUID();
    sessions.set(url + '/' + sessionId, { sessionId, phone });
    return Response.json(
      { sessionId, phone, text, shortcode: '144773', expiresAt: new Date(Date.now() + 300000) },
      { status: 201 }
    );
  }
  if (url.endsWith('/phone')) {
    const session = sessions.get(url.slice(0, -'/phone'.length));
    assert.ok(session);
    assert.equal(options.headers.Authorization, 'Bearer test');
    return Response.json({ ...session, verifiedAt: new Date().toISOString() });
  }
  assert.ok(sessions.has(url));
  return Response.json({ status: 'VERIFIED' });
};
