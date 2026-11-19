import 'dotenv/config';
import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { SystemClock } from './domain/clock.js';

const env = loadEnv();
const app = createApp({
  clock: new SystemClock(),
  corsOrigin: env.CORS_ORIGIN,
});

app.listen(env.PORT, () => {
  console.log(`Foclero backend listening on port ${env.PORT}`);
});
