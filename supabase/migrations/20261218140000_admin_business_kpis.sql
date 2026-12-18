-- Tableau de pilotage admin, lot 1 : indicateurs business (KPI 1 à 6).
--
-- Objectif : calculer en SQL, pour un mois donné (heure de Libreville), le
-- revenu encaissé, le MRR, les abonnés payants et offerts, le taux de
-- renouvellement, la conversion des gratuits et la santé des paiements, ainsi
-- que les séries mensuelles des graphiques et la liste des formules qui
-- expirent bientôt (relances).
--
-- Exclus partout : comptes admin (profiles.is_admin), paiements de test
-- (offer_code 'test' et 'test-admin').
--
-- Fonctions publiques (admin seulement, refus 42501 sinon) :
--   admin_business_kpis(p_month date)          -> jsonb (mois demandé + mois précédent)
--   admin_kpi_series(p_months integer)         -> jsonb (tableau, du plus ancien au plus récent)
--   admin_expiring_subscriptions(p_days integer) -> table (liste de relance)
-- Fonctions internes (aucun accès client) : _kpi_payments, _kpi_users, _admin_kpis_month.
--
-- Rollback :
--   drop function if exists public.admin_expiring_subscriptions(integer);
--   drop function if exists public.admin_kpi_series(integer);
--   drop function if exists public.admin_business_kpis(date);
--   drop function if exists public._admin_kpis_month(date);
--   drop function if exists public._kpi_users();
--   drop function if exists public._kpi_payments();

-- ---------------------------------------------------------------------------
-- Sources filtrées (internes)
-- ---------------------------------------------------------------------------

-- Paiements retenus pour le pilotage : ni test, ni compte admin.
create or replace function public._kpi_payments()
returns setof public.payments
language sql
stable
set search_path = public
as $$
  select p.*
  from public.payments p
  where coalesce(p.offer_code, '') not in ('test', 'test-admin')
    and not exists (select 1 from public.profiles a where a.id = p.user_id and a.is_admin);
$$;

-- Comptes retenus (date d'inscription Auth), hors admins.
create or replace function public._kpi_users()
returns table (id uuid, created_at timestamptz)
language sql
stable
set search_path = public
as $$
  select u.id, u.created_at
  from auth.users u
  where not exists (select 1 from public.profiles a where a.id = u.id and a.is_admin);
$$;

revoke all on function public._kpi_payments() from public, anon, authenticated;
revoke all on function public._kpi_users() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Indicateurs d'un mois (interne)
-- ---------------------------------------------------------------------------
-- Instantanés (MRR, abonnés) : fin du mois, ou maintenant pour le mois en cours.
-- Les abonnés « offerts » (actifs sans paiement couvrant aujourd'hui) ne se
-- reconstituent pas dans le passé : ils ne sont donnés que pour le mois en cours.

create or replace function public._admin_kpis_month(p_month date)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare
  v_tz constant text := 'Africa/Libreville';
  v_m date := date_trunc('month', p_month)::date;
  v_from timestamptz := v_m::timestamp at time zone v_tz;
  v_to timestamptz := (v_m + interval '1 month')::timestamp at time zone v_tz;
  v_cohort_from timestamptz := (v_m - interval '1 month')::timestamp at time zone v_tz;
  v_asof timestamptz := least(v_to, now());
  v_is_current boolean := v_to > now();
  v_revenue jsonb;
  v_subs jsonb;
  v_renewal jsonb;
  v_conversion jsonb;
  v_payments jsonb;
begin
  -- KPI 1 : revenu encaissé (ce qui revient à Iwadu, frais SasPay exclus).
  select jsonb_build_object(
           'amount', coalesce(round(sum(coalesce(p.net_amount, p.amount_xaf))), 0),
           'payments', count(*))
    into v_revenue
  from public._kpi_payments() p
  where p.status = 'paid' and p.paid_at >= v_from and p.paid_at < v_to;

  -- KPI 1 et 2 : abonnés payants (dernier paiement payé encore valable) et MRR.
  with latest as (
    select distinct on (p.user_id) p.user_id, p.plan, p.billing_period, p.months, p.amount_xaf, p.plan_expires_at
    from public._kpi_payments() p
    where p.status = 'paid' and p.paid_at <= v_asof
    order by p.user_id, p.paid_at desc
  ),
  paid_active as (
    select * from latest where plan_expires_at > v_asof
  ),
  offered as (
    -- Actifs aujourd'hui sans paiement qui les couvre : mois offerts, activation
    -- admin, phase de test.
    select pr.id, pr.plan
    from public.profiles pr
    where v_is_current
      and not pr.is_admin
      and pr.plan <> 'free'
      and pr.plan_expires_at > now()
      and not exists (select 1 from paid_active pa where pa.user_id = pr.id)
  ),
  plans as (
    select plan from paid_active
    union
    select plan from offered
  )
  select jsonb_build_object(
           'mrr', coalesce((select round(sum(
                     case when pa.billing_period = 'yearly' then pa.amount_xaf / 12.0
                          else pa.amount_xaf::numeric / greatest(pa.months, 1) end))
                   from paid_active pa), 0),
           'paid', (select count(*) from paid_active),
           'offered', case when v_is_current then (select count(*) from offered) end,
           'by_plan', coalesce((
             select jsonb_agg(jsonb_build_object(
                      'plan', pl.plan,
                      'paid', (select count(*) from paid_active pa where pa.plan = pl.plan),
                      'offered', case when v_is_current then (select count(*) from offered o where o.plan = pl.plan) end)
                    order by pl.plan)
             from plans pl), '[]'::jsonb))
    into v_subs;

  -- KPI 3 : renouvellement. Base : échéances réelles du mois déjà passées (pas
  -- de formule plus longue déjà payée plus de 7 jours avant). Renouvelé : un
  -- autre paiement payé entre J-7 et J+7. Une échéance encore dans son délai de
  -- 7 jours n'est comptée que si elle est déjà renouvelée.
  with ends as (
    select p.id, p.user_id, p.plan_expires_at as e
    from public._kpi_payments() p
    where p.status = 'paid'
      and p.plan_expires_at >= v_from and p.plan_expires_at < v_to
      and p.plan_expires_at <= now()
      and not exists (
        select 1 from public._kpi_payments() q
        where q.user_id = p.user_id and q.id <> p.id and q.status = 'paid'
          and q.paid_at < p.plan_expires_at - interval '7 days'
          and q.plan_expires_at > p.plan_expires_at)
  ),
  flagged as (
    select e.e, exists (
             select 1 from public._kpi_payments() q
             where q.user_id = e.user_id and q.id <> e.id and q.status = 'paid'
               and q.paid_at between e.e - interval '7 days' and e.e + interval '7 days') as renewed
    from ends e
  )
  select jsonb_build_object(
           'base', count(*) filter (where renewed or e + interval '7 days' <= now()),
           'renewed', count(*) filter (where renewed),
           'pending', count(*) filter (where not renewed and e + interval '7 days' > now()))
    into v_renewal
  from flagged;

  -- KPI 5 : conversion du mois et cohorte du mois précédent à 30 jours.
  with first_paid as (
    select p.user_id, min(p.paid_at) as fp
    from public._kpi_payments() p
    where p.status = 'paid'
    group by p.user_id
  )
  select jsonb_build_object(
           'signups', (select count(*) from public._kpi_users() u where u.created_at >= v_from and u.created_at < v_to),
           'new_paid', (select count(*) from first_paid f where f.fp >= v_from and f.fp < v_to),
           'cohort', jsonb_build_object(
             'month', to_char(v_m - interval '1 month', 'YYYY-MM'),
             'signups', (select count(*) from public._kpi_users() u
                         where u.created_at >= v_cohort_from and u.created_at < v_from),
             'converted', (select count(*) from public._kpi_users() u
                           join first_paid f on f.user_id = u.id
                           where u.created_at >= v_cohort_from and u.created_at < v_from
                             and f.fp <= u.created_at + interval '30 days'),
             'complete', v_from + interval '30 days' <= now()))
    into v_conversion;

  -- KPI 6 : santé des paiements (sessions créées dans le mois).
  select jsonb_build_object(
           'created', count(*),
           'paid', count(*) filter (where p.status = 'paid'),
           'failed', count(*) filter (where p.status = 'failed'),
           'expired', count(*) filter (where p.status = 'expired'),
           'cancelled', count(*) filter (where p.status = 'cancelled'),
           'pending', count(*) filter (where p.status = 'pending'),
           'pending_stale', count(*) filter (where p.status = 'pending' and p.created_at < now() - interval '2 hours'),
           'receipts_sent', count(*) filter (where p.status = 'paid' and p.receipt_email_sent_at is not null))
    into v_payments
  from public._kpi_payments() p
  where p.created_at >= v_from and p.created_at < v_to;

  return jsonb_build_object(
    'month', to_char(v_m, 'YYYY-MM'),
    'as_of', v_asof,
    'is_current', v_is_current,
    'revenue', v_revenue,
    'subscribers', v_subs,
    'renewal', v_renewal,
    'conversion', v_conversion,
    'payments', v_payments);
end;
$$;

revoke all on function public._admin_kpis_month(date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- API admin
-- ---------------------------------------------------------------------------

create or replace function public.admin_business_kpis(p_month date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_m date;
begin
  if not public.is_current_user_admin() then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;

  v_m := date_trunc('month', coalesce(p_month, (now() at time zone 'Africa/Libreville')::date))::date;

  return jsonb_build_object(
    'generated_at', now(),
    'current', public._admin_kpis_month(v_m),
    'previous', public._admin_kpis_month((v_m - interval '1 month')::date),
    -- KPI 4 : formules à relancer (toujours calculé à partir d'aujourd'hui).
    'expiring_7d', (
      select count(*) from public.profiles pr
      where not pr.is_admin and pr.plan <> 'free'
        and pr.plan_expires_at > now() and pr.plan_expires_at <= now() + interval '7 days'));
end;
$$;

create or replace function public.admin_kpi_series(p_months integer default 12)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_n integer := least(greatest(coalesce(p_months, 12), 1), 36);
  v_now date := date_trunc('month', (now() at time zone 'Africa/Libreville')::date)::date;
  v_out jsonb := '[]'::jsonb;
  v_k jsonb;
  i integer;
begin
  if not public.is_current_user_admin() then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;

  for i in reverse (v_n - 1)..0 loop
    v_k := public._admin_kpis_month((v_now - make_interval(months => i))::date);
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'month', v_k ->> 'month',
      'revenue', (v_k #>> '{revenue,amount}')::numeric,
      'payments', (v_k #>> '{revenue,payments}')::integer,
      'mrr', (v_k #>> '{subscribers,mrr}')::numeric,
      'paid_subscribers', (v_k #>> '{subscribers,paid}')::integer,
      'signups', (v_k #>> '{conversion,signups}')::integer,
      'new_paid', (v_k #>> '{conversion,new_paid}')::integer,
      'renewal_base', (v_k #>> '{renewal,base}')::integer,
      'renewed', (v_k #>> '{renewal,renewed}')::integer));
  end loop;

  return v_out;
end;
$$;

create or replace function public.admin_expiring_subscriptions(p_days integer default 7)
returns table (
  user_id uuid,
  nom text,
  email text,
  whatsapp text,
  plan text,
  plan_expires_at timestamptz,
  days_left integer,
  last_amount_xaf integer,
  is_paid boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_days integer := least(greatest(coalesce(p_days, 7), 1), 60);
begin
  if not public.is_current_user_admin() then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;

  return query
  select
    pr.id,
    pr.nom,
    u.email::text,
    pr.whatsapp,
    pr.plan,
    pr.plan_expires_at,
    ((pr.plan_expires_at at time zone 'Africa/Libreville')::date
      - (now() at time zone 'Africa/Libreville')::date)::integer,
    lp.amount_xaf,
    coalesce(lp.plan_expires_at > now(), false)
  from public.profiles pr
  left join auth.users u on u.id = pr.id
  left join lateral (
    select p.amount_xaf, p.plan_expires_at
    from public._kpi_payments() p
    where p.user_id = pr.id and p.status = 'paid'
    order by p.paid_at desc
    limit 1
  ) lp on true
  where not pr.is_admin
    and pr.plan <> 'free'
    and pr.plan_expires_at > now()
    and pr.plan_expires_at <= now() + make_interval(days => v_days)
  order by pr.plan_expires_at asc;
end;
$$;

revoke all on function public.admin_business_kpis(date) from public, anon;
revoke all on function public.admin_kpi_series(integer) from public, anon;
revoke all on function public.admin_expiring_subscriptions(integer) from public, anon;
grant execute on function public.admin_business_kpis(date) to authenticated;
grant execute on function public.admin_kpi_series(integer) to authenticated;
grant execute on function public.admin_expiring_subscriptions(integer) to authenticated;
