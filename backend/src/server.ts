import 'dotenv/config';
import { createApp } from './app.js';
import { createPool } from './config/db.js';
import { loadEnv } from './config/env.js';
import { SupabaseImageStorage } from './config/supabase.js';
import { SystemClock } from './domain/clock.js';
import type { ImageStorage } from './domain/types.js';
import { PgBoardRepository } from './repositories/boardRepository.js';
import { PgIdeaRepository } from './repositories/ideaRepository.js';
import { PgLinkRepository } from './repositories/linkRepository.js';
import { PgUserRepository } from './repositories/userRepository.js';
import { PgVoteRepository } from './repositories/voteRepository.js';

const env = loadEnv();
const pool = createPool(env.DATABASE_URL);
const userRepo = new PgUserRepository(pool);
const boardRepo = new PgBoardRepository(pool);
const ideaRepo = new PgIdeaRepository(pool);
const linkRepo = new PgLinkRepository(pool);
const voteRepo = new PgVoteRepository(pool);

const imageStorage: ImageStorage =
  env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
    ? new SupabaseImageStorage(
        env.SUPABASE_URL,
        env.SUPABASE_SERVICE_ROLE_KEY,
        env.SUPABASE_STORAGE_BUCKET,
      )
    : {
        async upload() {
          throw new Error(
            'Supabase Storage is not configured (set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)',
          );
        },
        async delete() {
          throw new Error(
            'Supabase Storage is not configured (set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)',
          );
        },
      };

const app = createApp({
  clock: new SystemClock(),
  corsOrigin: env.CORS_ORIGIN,
  jwtSecret: env.JWT_SECRET,
  jwtExpiresIn: env.JWT_EXPIRES_IN,
  userRepo,
  boardRepo,
  ideaRepo,
  linkRepo,
  voteRepo,
  imageStorage,
});

app.listen(env.PORT, () => {
  console.log(`Foclero backend listening on port ${env.PORT}`);
});
