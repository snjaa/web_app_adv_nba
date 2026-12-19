// Loaded only in the isolated Node test servers.
import assert from 'node:assert/strict';
process.env.VERIFY_MN_API_KEY = 'test';
const sessions = new Set();
globalThis.fetch = async (url, options) => {
  if (url === 'https://api.verify.mn/sessions') {
    assert.equal(options.method, 'POST');
    const { phone, text } = JSON.parse(options.body);
    const sessionId = crypto.randomUUID();
    sessions.add(url + '/' + sessionId);
    return Response.json(
      { sessionId, phone, text, shortcode: '144773', expiresAt: new Date(Date.now() + 300000) },
      { status: 201 }
    );
  }
  assert.ok(sessions.has(url));
  return Response.json({ status: 'VERIFIED' });
};
