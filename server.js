/* Optional local server. Node built-ins only: no Express, React, Vite or npm install. */
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { nbaAPI } = require('./server/nba-api.js');
const root = __dirname;
const { createAuth } = require('./server/auth.js');
const auth = createAuth(root);
const port = Number(process.env.PORT || 3000);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.png':'image/png', '.svg':'image/svg+xml', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const app = http.createServer(async (req, res) => {
    try {
        const url = new URL(req.url, 'http://127.0.0.1');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Referrer-Policy', 'same-origin');
        if (url.pathname.startsWith('/api/auth/') || url.pathname === '/api/account' || url.pathname.startsWith('/api/account/')) {
            await auth.handle(req, res, url); return;
        }
        if (url.pathname === '/api/nba') {
            const answer = await nbaAPI(new Request(url, { method: req.method }), process.env);
            res.writeHead(answer.status, Object.fromEntries(answer.headers));
            res.end(Buffer.from(await answer.arrayBuffer()));
            return;
        }
        if (!['GET', 'HEAD'].includes(req.method)) {
            res.writeHead(405);
            res.end();
            return;
        }
        const pathname = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
        // Only explicitly public files are served; server code and environment files stay private.
        if (!/^\/(index\.html|components\.html|(?:css|js|data)\/[a-z0-9-]+\.(?:css|js|json)|assets\/(?:players|teams)\/[a-z0-9-]+\.(?:png|svg))$/.test(pathname)) {
            res.writeHead(404);
            res.end('Not found');
            return;
        }
        const body = await fs.readFile(path.join(root, pathname));
        res.writeHead(200, { 'Content-Type': types[path.extname(pathname)], 'X-Content-Type-Options': 'nosniff' });
        res.end(req.method === 'HEAD' ? undefined : body);
    }
    catch {
        res.writeHead(404);
        res.end('Not found');
    }
});
app.on('error', error => {
    console.error(error.code === 'EADDRINUSE' ? `Port ${port} is busy. Set PORT=3001 and retry.` : error.message);
    process.exitCode = 1;
});
app.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`COURTSIDE IQ: http://localhost:${port}\nDefault: snapshot. API: /?data=live`));
