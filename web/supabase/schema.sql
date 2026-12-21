-- Fırsat Paneli Supabase Veritabanı Şeması

-- 1. WhatsApp numaralarının tutulduğu profiles tablosu
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  whatsapp_phone text not null,
  created_at timestamptz not null default now()
);

-- 2. Ürün / anahtar kelime takip kuralları
create table if not exists public.trackers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  keyword text not null,
  sources text[] not null default array['akakce']::text[],
  max_price numeric,
  interval_minutes integer not null default 15 check (interval_minutes in (15, 30, 60)),
  is_active boolean not null default true,
  last_run_at timestamptz,
  created_at timestamptz not null default now()
);

-- Mevcut kurulumlarda eksik takip alanlarını da ekle.
alter table public.trackers
  add column if not exists user_id uuid references public.profiles(id) on delete set null,
  add column if not exists last_run_at timestamptz;
alter table public.trackers alter column max_price drop not null;
update public.trackers set interval_minutes = 15 where interval_minutes < 15;
alter table public.trackers alter column interval_minutes set default 15;
alter table public.trackers drop constraint if exists trackers_interval_minutes_check;
alter table public.trackers add constraint trackers_interval_minutes_check check (interval_minutes in (15, 30, 60));

-- 3. Yakalanan fırsatlar
create table if not exists public.found_deals (
  id uuid primary key default gen_random_uuid(),
  tracker_id uuid references public.trackers(id) on delete set null,
  user_id uuid references public.profiles(id) on delete set null,
  title text,
  keyword text,
  price numeric not null,
  ai_reason text,
  product_url text,
  source text,
  seller text,
  seller_reputation_score integer,
  seller_reputation_summary text,
  seller_research_sources jsonb not null default '[]'::jsonb,
  warranty_type text,
  warranty_summary text,
  listing_details text,
  created_at timestamptz not null default now()
);

alter table public.found_deals
  add column if not exists user_id uuid references public.profiles(id) on delete set null,
  add column if not exists title text,
  add column if not exists keyword text,
  add column if not exists source text,
  add column if not exists seller text,
  add column if not exists seller_reputation_score integer,
  add column if not exists seller_reputation_summary text,
  add column if not exists seller_research_sources jsonb not null default '[]'::jsonb,
  add column if not exists warranty_type text,
  add column if not exists warranty_summary text,
  add column if not exists listing_details text;

-- Yetkiler ve RLS Politikaları
grant usage on schema public to anon, authenticated;
grant all on table public.profiles to anon, authenticated;
grant all on table public.trackers to anon, authenticated;
grant all on table public.found_deals to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.trackers enable row level security;
alter table public.found_deals enable row level security;

drop policy if exists "Allow all on profiles" on public.profiles;
create policy "Allow all on profiles" on public.profiles for all to anon, authenticated using (true) with check (true);

drop policy if exists "Allow all on trackers" on public.trackers;
create policy "Allow all on trackers" on public.trackers for all to anon, authenticated using (true) with check (true);

drop policy if exists "Allow all on found_deals" on public.found_deals;
create policy "Allow all on found_deals" on public.found_deals for all to anon, authenticated using (true) with check (true);
