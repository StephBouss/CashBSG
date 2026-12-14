-- Phase de test (14 décembre 2026 → 15 janvier 2027).
-- Spec : docs/superpowers/specs/2026-12-14-phase-test-design.md
--
-- 1. Réglage unique app_settings.beta_test + RPC publique get_beta_test().
-- 2. Accès Pro pour les testeurs jusqu'à la fin du test (inscription + comptes existants).
-- 3. Plafond IA hebdomadaire pendant le test (reserve_ai_usage / ai_usage_status).
-- 4. Avis des testeurs : table beta_feedback, RPC submit_beta_feedback / admin_list_beta_feedback.
-- 5. Offre de fin de test : upgrade_requests.offer_code fixé côté serveur.
--
-- Rollback :
--   update public.app_settings set value = value || '{"enabled": false}' where key = 'beta_test';
--   (désactive tout sans rien supprimer ; les comptes Pro de test expirent d'eux-mêmes)

-- ---------------------------------------------------------------------------
-- 1. Réglage
-- ---------------------------------------------------------------------------

insert into public.app_settings (key, value)
values (
  'beta_test',
  jsonb_build_object(
    'enabled', true,
    'ends_at', '2027-01-15T23:59:59+01:00',
    'ai_weekly_limit', 5,
    'offer_discount_pct', 30,
    'offer_months', 3,
    'offer_plans', jsonb_build_array('essentiel', 'pro'),
    'offer_valid_until', '2027-01-31T23:59:59+01:00'
  )
)
on conflict (key) do update set value = excluded.value, updated_at = now();

create or replace function public.beta_test_active()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select coalesce((s.value ->> 'enabled')::boolean, false)
       and now() <= (s.value ->> 'ends_at')::timestamptz
    from public.app_settings s
    where s.key = 'beta_test'
  ), false);
$$;

create or replace function public.beta_test_ends_at()
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select (s.value ->> 'ends_at')::timestamptz from public.app_settings s where s.key = 'beta_test';
$$;

revoke all on function public.beta_test_active() from public, anon, authenticated;
revoke all on function public.beta_test_ends_at() from public, anon, authenticated;

create or replace function public.get_beta_test()
returns table (
  active boolean,
  ends_at timestamptz,
  ai_weekly_limit integer,
  offer_active boolean,
  offer_discount_pct integer,
  offer_months integer,
  offer_plans text[],
  offer_valid_until timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    public.beta_test_active(),
    (s.value ->> 'ends_at')::timestamptz,
    (s.value ->> 'ai_weekly_limit')::integer,
    coalesce((s.value ->> 'enabled')::boolean, false)
      and now() > (s.value ->> 'ends_at')::timestamptz
      and now() <= (s.value ->> 'offer_valid_until')::timestamptz,
    (s.value ->> 'offer_discount_pct')::integer,
    (s.value ->> 'offer_months')::integer,
    array(select jsonb_array_elements_text(coalesce(s.value -> 'offer_plans', '[]'::jsonb))),
    (s.value ->> 'offer_valid_until')::timestamptz
  from public.app_settings s
  where s.key = 'beta_test';
$$;

revoke all on function public.get_beta_test() from public;
grant execute on function public.get_beta_test() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Accès Pro pendant le test
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id);

  insert into public.categories (user_id, nom, type) values
    (new.id, 'Salaire', 'revenu'),
    (new.id, 'Freelance / Activité annexe', 'revenu'),
    (new.id, 'Logement', 'depense'),
    (new.id, 'Transport', 'depense'),
    (new.id, 'Nourriture', 'depense'),
    (new.id, 'Assurances & remboursements', 'depense'),
    (new.id, 'Soins & vie courante', 'depense'),
    (new.id, 'Loisirs & sorties', 'depense'),
    (new.id, 'Imprévus / autres', 'depense');

  -- Phase de test : formule Pro jusqu'à la fin du test, attribuée ici (serveur)
  -- et non par le client. Le garde-fou protect_profile_privileges est levé le
  -- temps de cette seule mise à jour.
  if public.beta_test_active() then
    perform set_config('app.bypass_privilege_guard', 'on', true);
    update public.profiles
    set plan = 'pro', plan_expires_at = public.beta_test_ends_at()
    where id = new.id;
    perform set_config('app.bypass_privilege_guard', 'off', true);
  end if;

  return new;
end;
$$;

-- Comptes existants (hors admin) encore en formule Gratuite.
do $$
begin
  if public.beta_test_active() then
    perform set_config('app.bypass_privilege_guard', 'on', true);
    update public.profiles
    set plan = 'pro', plan_expires_at = public.beta_test_ends_at()
    where not is_admin
      and public.effective_plan_for(id) = 'free';
    perform set_config('app.bypass_privilege_guard', 'off', true);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Plafond IA hebdomadaire pendant le test
-- ---------------------------------------------------------------------------

create or replace function public.ai_weekly_limit_for(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when public.beta_test_active()
      and not coalesce((select p.is_admin from public.profiles p where p.id = p_user_id), false)
    then (select (s.value ->> 'ai_weekly_limit')::integer from public.app_settings s where s.key = 'beta_test')
  end;
$$;

revoke all on function public.ai_weekly_limit_for(uuid) from public, anon, authenticated;

-- Le type de retour change (colonnes ajoutées en fin) : drop + create.
drop function if exists public.reserve_ai_usage(uuid, text);

create function public.reserve_ai_usage(p_user_id uuid, p_kind text)
returns table (
  allowed boolean,
  reason text,
  usage_id bigint,
  plan text,
  month_used integer,
  month_limit integer,
  day_used integer,
  day_limit integer,
  week_used integer,
  week_limit integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tz constant text := 'Africa/Libreville';
  v_month_start timestamptz := date_trunc('month', now() at time zone v_tz) at time zone v_tz;
  v_day_start timestamptz := date_trunc('day', now() at time zone v_tz) at time zone v_tz;
  v_week_start timestamptz := date_trunc('week', now() at time zone v_tz) at time zone v_tz;
  v_plan text;
  v_month_limit integer;
  v_day_limit integer;
  v_week_limit integer;
  v_month_used integer := 0;
  v_day_used integer := 0;
  v_week_used integer := 0;
  v_id bigint;
begin
  if p_kind not in ('question', 'monthly_review', 'couple_review') then
    raise exception 'kind IA inconnu : %', p_kind;
  end if;

  -- Sérialise les réservations d'un même utilisateur (fin de transaction =
  -- fin d'appel de la fonction RPC).
  perform pg_advisory_xact_lock(hashtextextended('ai_usage:' || p_user_id::text, 0));

  v_plan := public.effective_plan_for(p_user_id);
  select c.ai_quota, c.ai_daily_limit into v_month_limit, v_day_limit
  from public.plan_catalog c where c.plan = v_plan;
  v_week_limit := public.ai_weekly_limit_for(p_user_id);

  select
    count(*) filter (where u.created_at >= v_month_start),
    count(*) filter (where u.created_at >= v_day_start),
    count(*) filter (where u.created_at >= v_week_start)
  into v_month_used, v_day_used, v_week_used
  from public.ai_usage u
  where u.user_id = p_user_id
    and u.kind = 'question'
    and u.created_at >= least(v_month_start, v_day_start, v_week_start);

  -- Les bilans (mensuel, couple) ne consomment pas le quota de questions.
  if p_kind = 'question' then
    if v_week_limit is not null and v_week_used >= v_week_limit then
      return query select false, 'week'::text, null::bigint, v_plan, v_month_used, v_month_limit, v_day_used, v_day_limit, v_week_used, v_week_limit;
      return;
    end if;
    if v_month_limit is not null and v_month_used >= v_month_limit then
      return query select false, 'month'::text, null::bigint, v_plan, v_month_used, v_month_limit, v_day_used, v_day_limit, v_week_used, v_week_limit;
      return;
    end if;
    if v_day_limit is not null and v_day_used >= v_day_limit then
      return query select false, 'day'::text, null::bigint, v_plan, v_month_used, v_month_limit, v_day_used, v_day_limit, v_week_used, v_week_limit;
      return;
    end if;
  end if;

  insert into public.ai_usage (user_id, kind, status)
  values (p_user_id, p_kind, 'reserved')
  returning id into v_id;

  if p_kind = 'question' then
    v_month_used := v_month_used + 1;
    v_day_used := v_day_used + 1;
    v_week_used := v_week_used + 1;
  end if;

  return query select true, null::text, v_id, v_plan, v_month_used, v_month_limit, v_day_used, v_day_limit, v_week_used, v_week_limit;
end;
$$;

revoke all on function public.reserve_ai_usage(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_ai_usage(uuid, text) to service_role;

drop function if exists public.ai_usage_status();

create function public.ai_usage_status()
returns table (
  month_used integer,
  month_limit integer,
  day_used integer,
  day_limit integer,
  week_used integer,
  week_limit integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tz constant text := 'Africa/Libreville';
  v_month_start timestamptz := date_trunc('month', now() at time zone v_tz) at time zone v_tz;
  v_day_start timestamptz := date_trunc('day', now() at time zone v_tz) at time zone v_tz;
  v_week_start timestamptz := date_trunc('week', now() at time zone v_tz) at time zone v_tz;
  v_plan text := public.effective_plan_for(auth.uid());
begin
  if auth.uid() is null then
    return;
  end if;
  return query
  select
    (count(*) filter (where u.created_at >= v_month_start))::integer,
    (select c.ai_quota from public.plan_catalog c where c.plan = v_plan),
    (count(*) filter (where u.created_at >= v_day_start))::integer,
    (select c.ai_daily_limit from public.plan_catalog c where c.plan = v_plan),
    (count(*) filter (where u.created_at >= v_week_start))::integer,
    public.ai_weekly_limit_for(auth.uid())
  from public.ai_usage u
  where u.user_id = auth.uid()
    and u.kind = 'question'
    and u.created_at >= least(v_month_start, v_day_start, v_week_start);
end;
$$;

revoke all on function public.ai_usage_status() from public, anon;
grant execute on function public.ai_usage_status() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Avis des testeurs
-- ---------------------------------------------------------------------------

create table if not exists public.beta_feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete set null,
  source text not null check (source in ('app', 'public')),
  client_hash text,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  country text not null check (country ~ '^[A-Z]{2}$' or country = 'OTHER'),
  impressions text not null check (char_length(btrim(impressions)) between 1 and 4000),
  improvements text check (improvements is null or char_length(improvements) <= 4000),
  rating smallint check (rating between 1 and 5),
  nps smallint check (nps between 0 and 10),
  profile text check (profile is null or char_length(profile) <= 40),
  current_tools text[] not null default '{}' check (cardinality(current_tools) <= 10),
  payment_methods text[] not null default '{}' check (cardinality(payment_methods) <= 12),
  price_range text check (price_range is null or char_length(price_range) <= 40),
  currency text check (currency is null or currency ~ '^[A-Z]{3,4}$')
);

create index if not exists beta_feedback_created_at_idx on public.beta_feedback (created_at desc);
create index if not exists beta_feedback_user_idx on public.beta_feedback (user_id, created_at desc);
create index if not exists beta_feedback_client_idx on public.beta_feedback (client_hash, created_at desc);

-- RLS sans policy : aucune lecture ni écriture directe. Tout passe par les RPC.
alter table public.beta_feedback enable row level security;

create or replace function public.submit_beta_feedback(
  p_name text,
  p_country text,
  p_impressions text,
  p_improvements text default null,
  p_rating integer default null,
  p_nps integer default null,
  p_profile text default null,
  p_current_tools text[] default '{}',
  p_payment_methods text[] default '{}',
  p_price_range text default null,
  p_currency text default null,
  p_website text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_ip text;
  v_hash text;
  v_count integer;
  v_id uuid;
begin
  -- Champ piège : un robot qui le remplit reçoit un faux succès, rien n'est enregistré.
  if coalesce(btrim(p_website), '') <> '' then
    return gen_random_uuid();
  end if;

  if v_uid is not null then
    select count(*) into v_count
    from public.beta_feedback
    where user_id = v_uid and created_at > now() - interval '1 day';
    if v_count >= 5 then
      raise exception 'beta_feedback_rate_limited' using errcode = 'P0001';
    end if;
  else
    -- Empreinte de l'adresse IP (jamais stockée en clair), renouvelée chaque jour.
    v_ip := split_part(
      coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', 'inconnue'),
      ',', 1
    );
    v_hash := encode(digest(btrim(v_ip) || ':' || current_date::text, 'sha256'), 'hex');

    select count(*) into v_count
    from public.beta_feedback
    where client_hash = v_hash and created_at > now() - interval '1 hour';
    if v_count >= 3 then
      raise exception 'beta_feedback_rate_limited' using errcode = 'P0001';
    end if;

    select count(*) into v_count
    from public.beta_feedback
    where user_id is null and created_at > now() - interval '1 hour';
    if v_count >= 60 then
      raise exception 'beta_feedback_rate_limited' using errcode = 'P0001';
    end if;
  end if;

  insert into public.beta_feedback (
    user_id, source, client_hash, name, country, impressions, improvements, rating, nps,
    profile, current_tools, payment_methods, price_range, currency
  ) values (
    v_uid,
    case when v_uid is null then 'public' else 'app' end,
    v_hash,
    btrim(p_name),
    upper(btrim(p_country)),
    btrim(p_impressions),
    nullif(btrim(coalesce(p_improvements, '')), ''),
    p_rating,
    p_nps,
    nullif(btrim(coalesce(p_profile, '')), ''),
    coalesce(p_current_tools, '{}'),
    coalesce(p_payment_methods, '{}'),
    nullif(btrim(coalesce(p_price_range, '')), ''),
    nullif(upper(btrim(coalesce(p_currency, ''))), '')
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.submit_beta_feedback(text, text, text, text, integer, integer, text, text[], text[], text, text, text) from public;
grant execute on function public.submit_beta_feedback(text, text, text, text, integer, integer, text, text[], text[], text, text, text) to anon, authenticated;

create or replace function public.admin_list_beta_feedback()
returns setof public.beta_feedback
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'Accès réservé à l''administrateur.' using errcode = '42501';
  end if;
  return query select * from public.beta_feedback order by created_at desc;
end;
$$;

revoke all on function public.admin_list_beta_feedback() from public, anon;
grant execute on function public.admin_list_beta_feedback() to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Offre de fin de test sur les demandes de formule
-- ---------------------------------------------------------------------------

alter table public.upgrade_requests add column if not exists offer_code text;

create or replace function public.stamp_upgrade_offer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings jsonb;
  v_user_created timestamptz;
begin
  -- Jamais imposé par le client : recalculé à chaque insertion.
  new.offer_code := null;

  select s.value into v_settings from public.app_settings s where s.key = 'beta_test';
  if v_settings is null or not coalesce((v_settings ->> 'enabled')::boolean, false) then
    return new;
  end if;

  select u.created_at into v_user_created from auth.users u where u.id = new.user_id;

  if now() > (v_settings ->> 'ends_at')::timestamptz
     and now() <= (v_settings ->> 'offer_valid_until')::timestamptz
     and v_user_created <= (v_settings ->> 'ends_at')::timestamptz
     and new.requested_plan in (select jsonb_array_elements_text(v_settings -> 'offer_plans'))
  then
    new.offer_code := 'beta' || (v_settings ->> 'offer_discount_pct');
  end if;

  return new;
end;
$$;

drop trigger if exists trg_stamp_upgrade_offer on public.upgrade_requests;
create trigger trg_stamp_upgrade_offer
before insert on public.upgrade_requests
for each row execute function public.stamp_upgrade_offer();
