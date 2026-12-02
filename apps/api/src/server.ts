// Menjalankan API.
//   DATABASE_URL   PostgreSQL (kosong = PGlite di DATA_DIR/pglite)
//   DATA_DIR       folder data (default ./data)
//   PORT           default 8787
//   NODE_ENV=production  cookie Secure, pesan galat ringkas
//   PENDAFTARAN_TERBUKA=1  siapa pun boleh mendaftar
//   PERCAYAI_PROXY=1       pakai X-Forwarded-For untuk IP klien
import fs from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { AntreanRender } from '@publikasi-bps/render/antrean';
import { bukaDb } from './db.ts';
import { buatAplikasi } from './app.ts';
import { KANTOR_KETAPANG, type ProfilKantor } from '@publikasi-bps/model';

const dataDir = path.resolve(process.env.DATA_DIR ?? 'data');
fs.mkdirSync(path.join(dataDir, 'pglite'), { recursive: true });
const db = await bukaDb({ url: process.env.DATABASE_URL, dataDir: process.env.DATABASE_URL ? undefined : path.join(dataDir, 'pglite') });
const perender = new AntreanRender();
// PROFIL_KANTOR: JSON ProfilKantor untuk kantor selain BPS Kabupaten Ketapang.
const kantor: ProfilKantor = process.env.PROFIL_KANTOR ? JSON.parse(process.env.PROFIL_KANTOR) : KANTOR_KETAPANG;
const app = buatAplikasi({
  db,
  dataDir,
  kantor,
  perender,
  produksi: process.env.NODE_ENV === 'production',
  pendaftaranTerbuka: process.env.PENDAFTARAN_TERBUKA === '1',
  percayaiProxy: process.env.PERCAYAI_PROXY === '1',
});

// Produksi: sajikan hasil build web (apps/web/dist) dari server yang sama.
const distWeb = path.resolve(import.meta.dirname, '../../web/dist');
if (fs.existsSync(distWeb)) {
  app.use('/*', serveStatic({ root: path.relative(process.cwd(), distWeb) }));
  app.get('*', async (c, next) => (c.req.path.startsWith('/api/') ? next() : c.html(fs.readFileSync(path.join(distWeb, 'index.html'), 'utf8'))));
}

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
