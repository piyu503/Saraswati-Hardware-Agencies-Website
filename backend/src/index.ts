import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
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

const frontendPublic = path.resolve(process.cwd(), '../frontend/.output/public');
const frontendServer = path.resolve(process.cwd(), '../frontend/.output/server/index.mjs');
if (fs.existsSync(frontendPublic)) {
  app.use(express.static(frontendPublic));
}
if (fs.existsSync(frontendServer)) {
  const savedPort = process.env.PORT;
  process.env.PORT = '4001';
  await import(pathToFileURL(frontendServer).href);
  process.env.PORT = savedPort;

  app.all('*', async (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/images')) {
      return next();
    }
    try {
      const targetUrl = `http://127.0.0.1:4001${req.originalUrl}`;
      const webRes = await fetch(targetUrl, {
        method: req.method,
        headers: {
          ...Object.fromEntries(
            Object.entries(req.headers).filter(([, v]) => typeof v === 'string') as [string, string][]
          ),
          host: req.get('host') || 'localhost:4000',
        },
      });
      res.status(webRes.status);
      webRes.headers.forEach((v, k) => {
        if (k.toLowerCase() !== 'transfer-encoding') res.setHeader(k, v);
      });
      const buf = Buffer.from(await webRes.arrayBuffer());
      res.send(buf);
    } catch (err) {
      next(err);
    }
  });
}

async function start() {
  await initDb();
  app.listen(port, () => {
    console.log(`Saraswati Agency backend listening on http://localhost:${port}`);
  });
}

start();
