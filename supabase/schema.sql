-- Portfolio Eduardo Gómez · Supabase schema
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Safe to re-run: every object is created only if missing.

-- ─────────────────────────────────────────────────────────────
-- 1. Admins: only users listed here can write.
-- ─────────────────────────────────────────────────────────────
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins
  for select using (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────
-- 2. Content tables
-- ─────────────────────────────────────────────────────────────
create table if not exists public.areas (
  slug text primary key check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (char_length(name) between 1 and 60),
  sort int not null default 0
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  code text check (char_length(code) <= 20),
  title text not null check (char_length(title) between 1 and 120),
  summary text not null default '' check (char_length(summary) <= 1200),
  areas text[] not null default '{}',
  status text not null default 'done' check (status in ('wip', 'done')),
  year int check (year between 1990 and 2100),
  image jsonb,
  tags text[] not null default '{}',
  sort int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  body text not null default '' check (char_length(body) <= 4000),
  date date,
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array'),
  published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.certifications (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 160),
  issuer text check (char_length(issuer) <= 120),
  kind text check (char_length(kind) <= 40),
  year int check (year between 1990 and 2100),
  url text check (url is null or url ~ '^https://'),
  sort int not null default 0
);

create index if not exists posts_date_idx on public.posts (date desc nulls last, created_at desc);
create index if not exists projects_sort_idx on public.projects (sort, created_at desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists projects_touch on public.projects;
create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- 3. Row level security: public reads published rows, admins write.
-- ─────────────────────────────────────────────────────────────
alter table public.areas enable row level security;
alter table public.projects enable row level security;
alter table public.posts enable row level security;
alter table public.certifications enable row level security;

drop policy if exists "public read areas" on public.areas;
create policy "public read areas" on public.areas for select using (true);
drop policy if exists "admin write areas" on public.areas;
create policy "admin write areas" on public.areas for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public read projects" on public.projects;
create policy "public read projects" on public.projects for select using (published or public.is_admin());
drop policy if exists "admin write projects" on public.projects;
create policy "admin write projects" on public.projects for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public read posts" on public.posts;
create policy "public read posts" on public.posts for select using (published or public.is_admin());
drop policy if exists "admin write posts" on public.posts;
create policy "admin write posts" on public.posts for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "public read certs" on public.certifications;
create policy "public read certs" on public.certifications for select using (true);
drop policy if exists "admin write certs" on public.certifications;
create policy "admin write certs" on public.certifications for all using (public.is_admin()) with check (public.is_admin());

-- ─────────────────────────────────────────────────────────────
-- 4. Storage: public bucket "media" (images up to 10 MB, videos up to 50 MB).
-- ─────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 52428800,
        array['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'video/mp4', 'video/webm'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public read media" on storage.objects;
create policy "public read media" on storage.objects
  for select using (bucket_id = 'media');
drop policy if exists "admin insert media" on storage.objects;
create policy "admin insert media" on storage.objects
  for insert with check (bucket_id = 'media' and public.is_admin());
drop policy if exists "admin update media" on storage.objects;
create policy "admin update media" on storage.objects
  for update using (bucket_id = 'media' and public.is_admin());
drop policy if exists "admin delete media" on storage.objects;
create policy "admin delete media" on storage.objects
  for delete using (bucket_id = 'media' and public.is_admin());
