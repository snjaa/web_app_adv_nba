// Tries each route module in order; the first one that handles the request wins.
import { nbaRoutes } from './nba.routes.js';
import { authRoutes } from './auth.routes.js';
import { avatarRoutes } from './avatar.routes.js';
import { accountRoutes } from './account.routes.js';
import { preferencesRoutes } from './preferences.routes.js';
import { staticRoutes } from './static.routes.js';

const routes = [
  nbaRoutes,
  authRoutes,
  avatarRoutes,
  accountRoutes,
  preferencesRoutes,
  staticRoutes,
];

export async function handleRoutes(ctx) {
  for (const route of routes) if (await route(ctx)) return;
}
