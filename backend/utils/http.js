// Small helpers for plain Node request/response handling.
export function json(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

export async function readJsonBody(req, limit = 24000) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > limit) throw Object.assign(Error('Request too large'), { code: 'BAD_BODY' });
  }
  return JSON.parse(text);
}
