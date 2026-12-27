-- Schéma minimal (rôles, auth, tables touchées) pour rejouer les migrations
-- de gamification dans un Postgres vierge (PGlite ou local), sans la prod.
create role anon nologin;
create role authenticated nologin;
create schema auth;
grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, email text, created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;

create table public.app_settings (key text primary key, value jsonb not null, updated_at timestamptz default now());
create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, pays text, is_admin boolean default false, created_at timestamptz default now());
create table public.categories (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, nom text, created_at timestamptz default now());
create table public.recurring_transactions (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, type text, created_at timestamptz default now());
create table public.expenses (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid, nom text default 'x', montant numeric default 1, statut text default 'a_payer', source text,
  date_echeance date default current_date, date_paiement timestamptz, recurring_id uuid references public.recurring_transactions(id) on delete set null,
  deleted_at timestamptz, created_at timestamptz default now());
create table public.incomes (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  montant numeric default 1, date date default current_date, recurring_id uuid references public.recurring_transactions(id) on delete set null,
  deleted_at timestamptz, created_at timestamptz default now());
create table public.goals (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, created_at timestamptz default now());
create table public.goal_contributions (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, goal_id uuid, montant numeric default 1, created_at timestamptz default now());
create table public.savings_accounts (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, created_at timestamptz default now());
create table public.savings_movements (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, account_id uuid, montant numeric default 1, date date default current_date, created_at timestamptz default now());
create table public.ai_messages (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, role text, content text, created_at timestamptz default now());
create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  type text not null, title text not null, message text not null, dedupe_key text not null, read boolean default false, created_at timestamptz default now(), unique (user_id, dedupe_key));
create table public.upgrade_requests (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, processed_by uuid, created_at timestamptz default now());
-- Simule generate_my_recurring_occurrences() : security definer, identité de l'utilisateur.
create function public.generate_my_recurring_occurrences() returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.expenses (user_id, recurring_id, statut)
  select r.user_id, r.id, 'paye' from public.recurring_transactions r where r.user_id = auth.uid();
end $$;
grant execute on function public.generate_my_recurring_occurrences() to authenticated;

-- Historique existant avant migration (reprise) : compte D, Gabon.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000d', 'd@t');
insert into public.profiles (id, pays) values ('00000000-0000-0000-0000-00000000000d', 'GA');
insert into public.recurring_transactions (id, user_id, type) values ('00000000-0000-0000-0000-000000000e01', '00000000-0000-0000-0000-00000000000d', 'depense');
insert into public.expenses (user_id, created_at) values ('00000000-0000-0000-0000-00000000000d', '2027-01-10 23:30:00+00');
insert into public.expenses (user_id, created_at, recurring_id) values ('00000000-0000-0000-0000-00000000000d', '2027-01-05 10:00:00+00', '00000000-0000-0000-0000-000000000e01');
insert into public.incomes (user_id, created_at) values ('00000000-0000-0000-0000-00000000000d', '2027-01-12 08:00:00+00');
