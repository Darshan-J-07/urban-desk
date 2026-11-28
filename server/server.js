import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { demoEnabled, getJwtSecret } from './config/security.js';
import { Notification } from './models/Notification.js';
import { connectDB } from './config/db.js';
import { seedDatabaseIfEmpty } from './seed/seeder.js';

import authRoutes from './routes/authRoutes.js';
import issueRoutes from './routes/issueRoutes.js';
import statsRoutes from './routes/statsRoutes.js';
import cronRoutes from './routes/cronRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config();

export const app = express();
const PORT = process.env.PORT || 5000;

const origins = (process.env.CORS_ORIGINS || 'http://localhost:3000').split(',').map((origin) => origin.trim());
app.use(cors({ origin: origins }));
app.use('/api/issues', issueRoutes);
app.use(express.json({ limit: '64kb' }));
app.use(express.urlencoded({ extended: false, limit: '64kb' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'UrbanDesk API', timestamp: new Date() });
});

app.use('/api/auth', authRoutes);
app.use('/api', statsRoutes);
app.use('/api/cron', cronRoutes);

app.use((err, req, res, next) => {
  console.error('[Server Error]', err.name);
  res.status(err.status || 500).json({
    error: err.status === 413 ? 'Request payload is too large.'
      : err.status && err.status < 500 ? 'Invalid request.' : 'Internal Server Error',
  });
});

async function startServer() {
  getJwtSecret();
  const disconnect = await connectDB().catch((error) => {
    throw new Error('Database connection unavailable (' + error.name + ').');
  });
  try {
    await Notification.init();
    if (demoEnabled()) await seedDatabaseIfEmpty();
  } catch (error) {
    await disconnect();
    throw error;
  }

  app.listen(PORT, demoEnabled() ? 'localhost' : '0.0.0.0', () => {
    console.log(`[UrbanDesk API] Running on http://localhost:${PORT}`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  startServer().catch((error) => {
    console.error('UrbanDesk startup failed:', error.name === 'Error' ? error.message : error.name);
    process.exitCode = 1;
  });
}
