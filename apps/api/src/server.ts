// Menjalankan API.
//   DATABASE_URL   PostgreSQL (kosong = PGlite di DATA_DIR/pglite)
//   DATA_DIR       folder data (default ./data)
//   PORT           default 8787
//   NODE_ENV=production  cookie Secure, pesan galat ringkas
//   PENDAFTARAN_TERBUKA=1  siapa pun boleh mendaftar
//   PERCAYAI_PROXY=1       pakai X-Forwarded-For untuk IP klien
import path from 'node:path';
import { serve } from '@hono/node-server';
import { AntreanRender } from '@publikasi-bps/render/antrean';
import { bukaDb } from './db.ts';
import { buatAplikasi } from './app.ts';

const dataDir = path.resolve(process.env.DATA_DIR ?? 'data');
const db = await bukaDb({ url: process.env.DATABASE_URL, dataDir: process.env.DATABASE_URL ? undefined : path.join(dataDir, 'pglite') });
const perender = new AntreanRender();
const app = buatAplikasi({
  db,
  dataDir,
  perender,
  produksi: process.env.NODE_ENV === 'production',
  pendaftaranTerbuka: process.env.PENDAFTARAN_TERBUKA === '1',
  percayaiProxy: process.env.PERCAYAI_PROXY === '1',
});

const port = Number(process.env.PORT ?? 8787);
const server = serve({ fetch: app.fetch, port }, () => console.log(`API berjalan di http://localhost:${port}`));

const berhenti = async () => {
  server.close();
  await perender.tutup();
  await db.tutup();
  process.exit(0);
};
process.on('SIGINT', berhenti);
process.on('SIGTERM', berhenti);
