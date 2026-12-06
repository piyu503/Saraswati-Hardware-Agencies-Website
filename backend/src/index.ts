import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { initDb } from './db.js';
import { publicRouter } from './routes/public.js';
import { adminRouter } from './routes/admin.js';

const app = express();
const port = Number(process.env.PORT || 4000);
const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:8080,http://localhost:5173';

app.use(cors({ origin: corsOrigin.split(',').map((s) => s.trim()) }));
app.use(express.json({ limit: '10mb' }));
app.use('/images', express.static(path.resolve(process.cwd(), 'extracted-images')));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'saraswati-agency-backend' });
});

app.use('/api/public', publicRouter);
app.use('/api/admin', adminRouter);

const frontendDist = path.resolve(process.cwd(), '../frontend/.output/public');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

async function start() {
  await initDb();
  app.listen(port, () => {
    console.log(`Saraswati Agency backend listening on http://localhost:${port}`);
  });
}

start();
