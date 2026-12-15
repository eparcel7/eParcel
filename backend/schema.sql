-- eParcel backend foundation for Supabase (PostgreSQL)
-- Apply only after creating a Supabase project and reviewing this schema.
-- Never expose the service-role key in the website or Android app.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text unique,
  role text not null default 'customer' check (role in ('admin','franchise','customer','sales_executive','staff')),
  franchise_id uuid,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.franchises (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.profiles drop constraint if exists profiles_franchise_id_fkey;
alter table public.profiles add constraint profiles_franchise_id_fkey foreign key (franchise_id) references public.franchises(id);

create table if not exists public.rate_rules (
  id uuid primary key default gen_random_uuid(),
  audience text not null check (audience in ('franchise','customer','one_time')),
  franchise_id uuid references public.franchises(id),
  destination_country text not null,
  carrier text not null default 'Any',
  weight_from numeric(10,3) not null check (weight_from >= 0),
  weight_to numeric(10,3) not null check (weight_to > weight_from),
  base_price numeric(12,2) not null check (base_price >= 0),
  selling_margin numeric(12,2) not null default 0,
  extra_per_kg numeric(12,2) not null default 0,
  fuel_percent numeric(7,3) not null default 0,
  other_surcharge numeric(12,2) not null default 0,
  gst_percent numeric(7,3) not null default 0,
  minimum_charge numeric(12,2) not null default 0,
  active boolean not null default true,
  valid_from date not null default current_date,
  valid_until date,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check (audience <> 'franchise' or franchise_id is not null),
  check (audience = 'franchise' or franchise_id is null)
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  booking_code text not null unique,
  customer_id uuid references public.profiles(id),
  franchise_id uuid references public.franchises(id),
  sales_executive_id uuid references public.profiles(id),
  created_by uuid references public.profiles(id),
  channel text not null check (channel in ('franchise','customer','one_time','sales_executive','admin')),
  customer_name text not null,
  customer_phone text not null,
  destination_country text not null,
  carrier text,
  weight_kg numeric(10,3) not null check (weight_kg > 0),
  base_cost numeric(12,2) not null default 0,
  surcharge numeric(12,2) not null default 0,
  margin_amount numeric(12,2) not null default 0,
  tax_amount numeric(12,2) not null default 0,
  selling_price numeric(12,2) not null default 0,
  sales_commission_per_kg numeric(12,2) not null default 0,
  sales_commission_total numeric(12,2) not null default 0,
  status text not null default 'booked',
  tracking_number text,
  price_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id),
  booking_id uuid references public.bookings(id),
  entry_type text not null check (entry_type in ('booking_debit','payment_credit','adjustment')),
  amount numeric(12,2) not null check (amount > 0),
  payment_mode text,
  reference text,
  remarks text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.tracking_events (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  status text not null,
  location text,
  details text,
  event_time timestamptz not null default now(),
  created_by uuid references public.profiles(id)
);

create table if not exists public.sales_commissions (
  id uuid primary key default gen_random_uuid(),
  sales_executive_id uuid not null references public.profiles(id),
  booking_id uuid not null unique references public.bookings(id),
  weight_kg numeric(10,3) not null,
  commission_per_kg numeric(12,2) not null,
  commission_amount numeric(12,2) not null,
  status text not null default 'pending' check (status in ('pending','approved','paid','cancelled')),
  created_at timestamptz not null default now()
);

create or replace function public.current_role()
returns text language sql stable security definer set search_path = public
as $$ select role from public.profiles where id = auth.uid() and active = true $$;

create or replace function public.current_franchise_id()
returns uuid language sql stable security definer set search_path = public
as $$ select franchise_id from public.profiles where id = auth.uid() and active = true $$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce(public.current_role() = 'admin', false) $$;

alter table public.profiles enable row level security;
alter table public.franchises enable row level security;
alter table public.rate_rules enable row level security;
alter table public.bookings enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.tracking_events enable row level security;
alter table public.sales_commissions enable row level security;

drop policy if exists "profiles read self or admin" on public.profiles;
create policy "profiles read self or admin" on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin() or (role = 'customer' and public.current_role() = 'franchise' and franchise_id = public.current_franchise_id()));
drop policy if exists "profiles update self basic fields" on public.profiles;
create policy "profiles update self basic fields" on public.profiles for update to authenticated using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

drop policy if exists "franchises visible to own users or admin" on public.franchises;
create policy "franchises visible to own users or admin" on public.franchises for select to authenticated using (public.is_admin() or id = public.current_franchise_id());
drop policy if exists "franchises admin manage" on public.franchises;
create policy "franchises admin manage" on public.franchises for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "rates admin manage and scoped read" on public.rate_rules;
create policy "rates admin manage and scoped read" on public.rate_rules for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "rates active public quote read" on public.rate_rules;
create policy "rates active public quote read" on public.rate_rules for select to anon, authenticated using (active = true and current_date >= valid_from and (valid_until is null or current_date <= valid_until) and audience = 'one_time');
drop policy if exists "rates franchise scoped read" on public.rate_rules;
create policy "rates franchise scoped read" on public.rate_rules for select to authenticated using (active = true and audience = 'franchise' and franchise_id = public.current_franchise_id());
drop policy if exists "rates customer read" on public.rate_rules;
create policy "rates customer read" on public.rate_rules for select to authenticated using (active = true and audience = 'customer');

drop policy if exists "bookings scoped read" on public.bookings;
create policy "bookings scoped read" on public.bookings for select to authenticated using (
  public.is_admin() or customer_id = auth.uid() or sales_executive_id = auth.uid()
  or (franchise_id is not null and franchise_id = public.current_franchise_id())
);
drop policy if exists "bookings admin or own-role insert" on public.bookings;
create policy "bookings admin or own-role insert" on public.bookings for insert to authenticated with check (
  public.is_admin() or customer_id = auth.uid()
  or (public.current_role() = 'franchise' and franchise_id = public.current_franchise_id())
  or (public.current_role() = 'sales_executive' and sales_executive_id = auth.uid())
);
drop policy if exists "bookings admin update" on public.bookings;
create policy "bookings admin update" on public.bookings for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "ledger customer or admin read" on public.ledger_entries;
create policy "ledger customer or admin read" on public.ledger_entries for select to authenticated using (public.is_admin() or customer_id = auth.uid());
drop policy if exists "ledger admin manage" on public.ledger_entries;
create policy "ledger admin manage" on public.ledger_entries for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "tracking visible with booking" on public.tracking_events;
create policy "tracking visible with booking" on public.tracking_events for select to authenticated using (
  public.is_admin() or exists (select 1 from public.bookings b where b.id = booking_id and (b.customer_id = auth.uid() or b.franchise_id = public.current_franchise_id() or b.sales_executive_id = auth.uid()))
);
drop policy if exists "tracking admin manage" on public.tracking_events;
create policy "tracking admin manage" on public.tracking_events for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "commission own or admin read" on public.sales_commissions;
create policy "commission own or admin read" on public.sales_commissions for select to authenticated using (public.is_admin() or sales_executive_id = auth.uid());
drop policy if exists "commission admin manage" on public.sales_commissions;
create policy "commission admin manage" on public.sales_commissions for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- IMPORTANT SECURITY NOTE:
-- Promote the first trusted owner profile to role='admin' manually from the Supabase SQL editor.
-- Do not allow users to self-assign roles or franchise_id. Restrict profile updates to safe columns
-- with a database trigger or server-side function before enabling public sign-up in production.
-- Configure Supabase Phone OTP and verify the account before creating customer profiles.
-- Add server-side booking/pricing functions so the browser cannot submit or alter price snapshots.
