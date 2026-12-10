-- Fırsat Paneli Supabase Veritabanı Şeması
-- Bu SQL kodunu Supabase Dashboard -> SQL Editor bölümünde çalıştırın.

-- 1. WhatsApp numaralarının tutulduğu profiles tablosu
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  whatsapp_phone text not null,
  created_at timestamptz not null default now()
);

-- 2. Ürün / anahtar kelime takip kuralları
create table if not exists public.trackers (
  id uuid primary key default gen_random_uuid(),
  keyword text not null,
  sources text[] not null default array['akakce']::text[],
  max_price numeric not null,
  check_interval integer not null default 30 check (check_interval in (15, 30, 60)),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Yakalanan fırsatlar
create table if not exists public.found_deals (
  id uuid primary key default gen_random_uuid(),
  tracker_id uuid references public.trackers(id) on delete set null,
  title text,
  keyword text,
  price numeric not null,
  ai_note text,
  url text,
  source text,
  created_at timestamptz not null default now()
);

-- RLS Politikaları (Admin paneli doğrudan erişim için)
alter table public.profiles enable row level security;
alter table public.trackers enable row level security;
alter table public.found_deals enable row level security;

create policy "Allow all on profiles" on public.profiles for all using (true) with check (true);
create policy "Allow all on trackers" on public.trackers for all using (true) with check (true);
create policy "Allow all on found_deals" on public.found_deals for all using (true) with check (true);
