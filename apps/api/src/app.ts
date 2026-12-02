import { Hono } from 'hono';
import { Galat, type Env, type Konteks } from './konteks.ts';
import { ruteAuth, rutePengguna } from './auth.ts';
import { ruteProyek } from './proyek.ts';
import { ruteAset } from './aset.ts';
import { ruteRender } from './render.ts';
import { ruteDuplikat } from './duplikat.ts';

export function buatAplikasi(k: Konteks) {
  const app = new Hono<Env>();

  // Tolak permintaan pengubah dari origin lain (lapisan tambahan di atas cookie SameSite=Lax).
  app.use('/api/*', async (c, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const origin = c.req.header('origin');
      if (origin) {
        let host: string | null = null;
        try { host = new URL(origin).host; } catch { /* origin tidak valid */ }
        if (host !== c.req.header('host')) throw new Galat(403, 'Origin permintaan tidak diizinkan');
      }
    }
    await next();
  });

  app.get('/api/kesehatan', (c) => c.json({ ok: true }));
  app.route('/api/auth', ruteAuth(k));
  app.route('/api/pengguna', rutePengguna(k));
  app.route('/api/proyek', ruteProyek(k));
  app.route('/api/proyek', ruteAset(k));
  app.route('/api/proyek', ruteRender(k));
  app.route('/api/proyek', ruteDuplikat(k));

  app.notFound((c) => c.json({ galat: 'Tidak ditemukan' }, 404));
  app.onError((e, c) => {
    if (e instanceof Galat) return c.json({ galat: e.message, ...e.detail }, e.status as any);
    console.error(e);
    return c.json({ galat: 'Kesalahan server' }, 500);
  });
  return app;
}
