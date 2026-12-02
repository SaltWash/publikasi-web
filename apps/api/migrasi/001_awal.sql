create table pengguna (
  id uuid primary key default gen_random_uuid(),
  surel text not null unique,
  nama text not null,
  hash_sandi text not null,
  -- Admin global: mengelola akun pengguna.
  admin boolean not null default false,
  aktif boolean not null default true,
  dibuat timestamptz not null default now()
);

create table sesi (
  -- SHA-256 dari token sesi; token mentah hanya ada di cookie pengguna.
  id text primary key,
  pengguna_id uuid not null references pengguna (id) on delete cascade,
  kedaluwarsa timestamptz not null,
  dibuat timestamptz not null default now()
);
create index sesi_pengguna on sesi (pengguna_id);

create table proyek (
  id uuid primary key default gen_random_uuid(),
  judul text not null,
  -- Konten publikasi (skema packages/model).
  data jsonb not null,
  -- Bertambah setiap kali konten disimpan.
  versi integer not null default 1,
  -- Versi terakhir setiap bagian diubah, mis. {"meta": 3, "bab:ab12": 7, "urutan-bab": 2},
  -- dipakai untuk mendeteksi konflik per bagian, bukan per dokumen.
  versi_bagian jsonb not null default '{}',
  dibuat_oleh uuid references pengguna (id) on delete set null,
  dibuat timestamptz not null default now(),
  diubah timestamptz not null default now()
);

create table anggota (
  proyek_id uuid not null references proyek (id) on delete cascade,
  pengguna_id uuid not null references pengguna (id) on delete cascade,
  peran text not null check (peran in ('pemilik', 'penyunting', 'penulis', 'pembaca')),
  primary key (proyek_id, pengguna_id)
);
create index anggota_pengguna on anggota (pengguna_id);

create table revisi (
  proyek_id uuid not null references proyek (id) on delete cascade,
  versi integer not null,
  data jsonb not null,
  pengguna_id uuid references pengguna (id) on delete set null,
  ringkasan text not null,
  dibuat timestamptz not null default now(),
  primary key (proyek_id, versi)
);

create table aset (
  id uuid primary key default gen_random_uuid(),
  proyek_id uuid not null references proyek (id) on delete cascade,
  nama_asli text not null,
  jenis text not null,
  ekstensi text not null,
  ukuran integer not null,
  sha256 text not null,
  lebar_px integer,
  tinggi_px integer,
  diunggah_oleh uuid references pengguna (id) on delete set null,
  dibuat timestamptz not null default now()
);
create index aset_proyek on aset (proyek_id);

create table kunci_bab (
  proyek_id uuid not null references proyek (id) on delete cascade,
  bab_id text not null,
  pengguna_id uuid not null references pengguna (id) on delete cascade,
  kedaluwarsa timestamptz not null,
  primary key (proyek_id, bab_id)
);
