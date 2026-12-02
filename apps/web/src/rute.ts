// Routing berbasis hash: #/proyek/<id>/<bagian>/<sub>
import { useSyncExternalStore } from 'react';

const ambil = () => window.location.hash.replace(/^#\/?/, '');
const langganan = (f: () => void) => {
  window.addEventListener('hashchange', f);
  return () => window.removeEventListener('hashchange', f);
};

export function useRute(): string[] {
  const h = useSyncExternalStore(langganan, ambil);
  return h.split('/').filter(Boolean).map(decodeURIComponent);
}

export function pindah(jalur: string) {
  window.location.hash = jalur.startsWith('/') ? jalur : '/' + jalur;
}
