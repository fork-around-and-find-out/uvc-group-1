// Every setting this service reads from its environment, in one place. The defaults are for npm run dev.
import 'dotenv/config';

// No tokens can be made or checked without it
if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is not set. Add it to .env (see .env.example)');
}

export const config = {
  port: Number(process.env.PORT) || 4001,
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || 'file:./data/database.sqlite',
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
};
