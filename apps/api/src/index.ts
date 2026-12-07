import { serve } from '@hono/node-server';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3001);
const hostname = process.env.HOST ?? '0.0.0.0';
const app = createApp();

serve({ fetch: app.fetch, port, hostname }, (info) => {
  console.log(`cestavoa API listening on http://${hostname}:${info.port}`);
});
