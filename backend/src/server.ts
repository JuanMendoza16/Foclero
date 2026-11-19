import 'dotenv/config';
import { createApp } from './app.js';
import { createPool } from './config/db.js';
import { loadEnv } from './config/env.js';
import { SystemClock } from './domain/clock.js';
import { PgBoardRepository } from './repositories/boardRepository.js';
import { PgUserRepository } from './repositories/userRepository.js';

const env = loadEnv();
const pool = createPool(env.DATABASE_URL);
const userRepo = new PgUserRepository(pool);
const boardRepo = new PgBoardRepository(pool);

const app = createApp({
  clock: new SystemClock(),
  corsOrigin: env.CORS_ORIGIN,
  jwtSecret: env.JWT_SECRET,
  jwtExpiresIn: env.JWT_EXPIRES_IN,
  userRepo,
  boardRepo,
});

app.listen(env.PORT, () => {
  console.log(`Foclero backend listening on port ${env.PORT}`);
});
