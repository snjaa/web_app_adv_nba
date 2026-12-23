// Backend entry point. Run from the project root with: node server.js  (or npm start)
import { attachArena } from './arena/local.js';
import http from 'node:http';
import { loadEnv, getConfig } from './config/index.js';
import { json } from './utils/http.js';
import { checkRequest } from './middleware/security.js';
import { initUsers } from './services/users.service.js';
import { currentUser, initSessions } from './services/session.service.js';
import { handleRoutes } from './routes/index.js';

loadEnv();
const config = getConfig();
await initUsers();
await initSessions();

const server = http.createServer(async (req, res) => {
  try {
    if (!checkRequest(req, res, config)) return;
    const url = new URL(req.url, config.origin);
    await handleRoutes({ req, res, url, user: await currentUser(req), config });
  } catch (error) {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    if (error instanceof SyntaxError || error.code === 'BAD_BODY')
      json(res, { error: 'Invalid request body' }, 400);
    else {
      console.error(error.message);
      json(res, { error: 'Internal server error' }, 500);
    }
  }
});

attachArena(server, config);
server.on('error', (e) => {
  console.error(
    e.code === 'EADDRINUSE'
      ? `Port ${config.port} is busy. Run: PORT=3001 node server.js`
      : e.message
  );
  process.exitCode = 1;
});
server.listen(config.port, config.host, () =>
  console.log(
    `Courtside IQ: ${config.origin}\nNBA API: ${config.sportradarKey ? 'configured' : 'add your key to .env'}\nStop: Control+C`
  )
);
