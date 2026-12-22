import { serve } from '@hono/node-server';
import { app } from './app';

// Amplify Gen 3 compute (adapter-nodejs) passes HOST and PORT; locally it defaults to 8787.
serve({
  fetch: app.fetch,
  hostname: process.env.HOST ?? '127.0.0.1',
  port: Number(process.env.PORT ?? 8787),
});
