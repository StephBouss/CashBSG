-- Tableau de pilotage admin, lot 2 : usage et croissance (KPI 7 à 15).
--
-- Objectif : calculer en SQL, pour un mois donné (heure de Libreville),
-- l'activation, la rétention J7/J30 par cohorte, les utilisateurs actifs,
-- le coût de l'IA par abonné et par gratuit actif, la marge estimée, les
-- inscriptions par jour (part parrainage), le parrainage, le défi 7 jours et
-- la satisfaction (note moyenne, NPS).
--
-- « Activité » = opération saisie par l'utilisateur (revenu ou dépense non
-- supprimé, hors lignes générées automatiquement par une récurrence) ou appel
-- à l'IA (ai_usage).
-- Exclus partout : comptes admin (profiles.is_admin), paiements de test
-- (via _kpi_payments du lot 1), lignes supprimées (deleted_at).
--
-- Dépend du lot 1 (20261218090000_admin_business_kpis) : _kpi_payments, _kpi_users.
--
-- Fonction publique (admin seulement, refus 42501 sinon) :
--   admin_usage_kpis(p_month date) -> jsonb (mois demandé + mois précédent + cohortes)
-- Fonctions internes (aucun accès client) : _kpi_activity, _kpi_paid_active, _admin_usage_month.
--
-- Rollback :
--   drop function if exists public.admin_usage_kpis(date);
--   drop function if exists public._admin_usage_month(date);
--   drop function if exists public._kpi_paid_active(timestamptz);
--   drop function if exists public._kpi_activity();

-- ---------------------------------------------------------------------------
-- Sources filtrées (internes)
-- ---------------------------------------------------------------------------

-- Activité réelle des comptes non admin : opérations saisies et appels IA.
create or replace function public._kpi_activity()
returns table (user_id uuid, at timestamptz, kind text)
language sql
stable
set search_path = public
as $$
  select a.user_id, a.at, a.kind
  from (
    select i.user_id, i.created_at as at, 'operation'::text as kind
    from public.incomes i
    where i.deleted_at is null and i.recurring_id is null and i.recurrence_source_id is null
    union all
    select e.user_id, e.created_at, 'operation'
    from public.expenses e
    where e.deleted_at is null and e.recurring_id is null
    union all
    select u.user_id, u.created_at, 'ai'
    from public.ai_usage u
  ) a
  where not exists (select 1 from public.profiles p where p.id = a.user_id and p.is_admin);
$$;

-- Abonnés payants actifs à un instant donné (même règle que le lot 1).
create or replace function public._kpi_paid_active(p_at timestamptz)
returns table (user_id uuid)
language sql
stable
set search_path = public
as $$
  select l.user_id
  from (
    select distinct on (p.user_id) p.user_id, p.plan_expires_at
    from public._kpi_payments() p
    where p.status = 'paid' and p.paid_at <= p_at
    order by p.user_id, p.paid_at desc
  ) l
  where l.plan_expires_at > p_at;
$$;

revoke all on function public._kpi_activity() from public, anon, authenticated;
revoke all on function public._kpi_paid_active(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Indicateurs d'usage d'un mois (interne)
-- ---------------------------------------------------------------------------
-- Les fenêtres glissantes (activation, actifs 7/30 jours, inscriptions par
-- jour) se terminent à « as_of » : maintenant pour le mois en cours, sinon la
-- fin du mois.

create or replace function public._admin_usage_month(p_month date)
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
  v_asof timestamptz := least(v_to, now());
  v_is_current boolean := v_to > now();
  v_activation jsonb;
  v_active jsonb;
  v_ai jsonb;
  v_daily jsonb;
  v_referral jsonb;
  v_challenge jsonb;
  v_satisfaction jsonb;
  v_revenue numeric;
begin
  -- KPI 7 : activation. Inscrits depuis 7 à 30 jours ; activés = au moins
  -- 3 opérations dans leurs 7 premiers jours. « paid » alimente l'entonnoir
  -- Inscrits → Activés → Payants (payé au moins une fois avant as_of).
  with cohort as (
    select u.id, u.created_at
    from public._kpi_users() u
    where u.created_at > v_asof - interval '30 days'
      and u.created_at <= v_asof - interval '7 days'
  ),
  flags as (
    select c.id,
           (select count(*) from public._kpi_activity() a
             where a.user_id = c.id and a.kind = 'operation'
               and a.at >= c.created_at and a.at < c.created_at + interval '7 days') >= 3 as activated,
           exists (select 1 from public._kpi_payments() p
                    where p.user_id = c.id and p.status = 'paid' and p.paid_at <= v_asof) as paid
    from cohort c
  )
  select jsonb_build_object(
           'eligible', count(*),
           'activated', count(*) filter (where activated),
           'paid', count(*) filter (where paid))
    into v_activation
  from flags;

  -- KPI 9 : utilisateurs actifs (activité) et connectés (last_sign_in_at).
  select jsonb_build_object(
           'active_7d', (select count(distinct a.user_id) from public._kpi_activity() a
                          where a.at > v_asof - interval '7 days' and a.at <= v_asof),
           'active_30d', (select count(distinct a.user_id) from public._kpi_activity() a
                           where a.at > v_asof - interval '30 days' and a.at <= v_asof),
           'active_month', (select count(distinct a.user_id) from public._kpi_activity() a
                             where a.at >= v_from and a.at < v_to),
           -- Dernière connexion : n'existe qu'au présent, donc mois en cours seulement.
           'signed_in_7d', case when v_is_current then (
                             select count(*) from auth.users u
                             where u.last_sign_in_at > now() - interval '7 days'
                               and not exists (select 1 from public.profiles p where p.id = u.id and p.is_admin)) end,
           'signed_in_30d', case when v_is_current then (
                              select count(*) from auth.users u
                              where u.last_sign_in_at > now() - interval '30 days'
                                and not exists (select 1 from public.profiles p where p.id = u.id and p.is_admin)) end)
    into v_active;

  -- KPI 10 : coût IA du mois (USD), réparti entre abonnés payants (actifs à
  -- as_of) et gratuits actifs (activité dans le mois, sans formule payée).
  with paid as (
    select user_id from public._kpi_paid_active(v_asof)
  ),
  active_month as (
    select distinct a.user_id from public._kpi_activity() a where a.at >= v_from and a.at < v_to
  ),
  cost as (
    select u.user_id, sum(u.cost_usd) as usd
    from public.ai_usage u
    where u.created_at >= v_from and u.created_at < v_to
      and not exists (select 1 from public.profiles p where p.id = u.user_id and p.is_admin)
    group by u.user_id
  )
  select jsonb_build_object(
           'cost_usd', coalesce((select sum(usd) from cost), 0),
           'paid_cost_usd', coalesce((select sum(c.usd) from cost c join paid using (user_id)), 0),
           'paid_users', (select count(*) from paid),
           'free_cost_usd', coalesce((select sum(c.usd) from cost c where not exists (select 1 from paid p where p.user_id = c.user_id)), 0),
           'free_active', (select count(*) from active_month am where not exists (select 1 from paid p where p.user_id = am.user_id)))
    into v_ai;

  -- KPI 11 : revenu encaissé du mois (même règle que le lot 1), pour la marge.
  select coalesce(round(sum(coalesce(p.net_amount, p.amount_xaf))), 0)
    into v_revenue
  from public._kpi_payments() p
  where p.status = 'paid' and p.paid_at >= v_from and p.paid_at < v_to;

  -- KPI 12 : inscriptions par jour sur les 30 jours qui finissent à as_of,
  -- dont filleuls (referrals.referred_id).
  with days as (
    select generate_series(((v_asof - interval '1 microsecond') at time zone v_tz)::date - 29,
                           ((v_asof - interval '1 microsecond') at time zone v_tz)::date,
                           interval '1 day')::date as d
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'day', to_char(d.d, 'YYYY-MM-DD'),
           'signups', (select count(*) from public._kpi_users() u where (u.created_at at time zone v_tz)::date = d.d),
           'referred', (select count(*) from public._kpi_users() u
                         where (u.created_at at time zone v_tz)::date = d.d
                           and exists (select 1 from public.referrals r where r.referred_id = u.id)))
           order by d.d), '[]'::jsonb)
    into v_daily
  from days d;

  -- KPI 13 : parrainage du mois (filleuls non admin).
  select jsonb_build_object(
           'referred', count(*) filter (where r.created_at >= v_from and r.created_at < v_to),
           'converted', count(*) filter (where r.converted_at >= v_from and r.converted_at < v_to),
           'rewarded', count(*) filter (where r.rewarded_at >= v_from and r.rewarded_at < v_to))
    into v_referral
  from public.referrals r
  where not exists (select 1 from public.profiles p where p.id = r.referred_id and p.is_admin);

  -- KPI 14 : défi 7 jours lancé dans le mois. Conversion : premier paiement
  -- réussi entre le début du défi et 14 jours après sa fin (start_date + 7 j),
  -- mesurée seulement sur les défis dont cette fenêtre est close.
  with ch as (
    select c.user_id, c.status, c.start_date,
           ((c.start_date + 21)::timestamp at time zone v_tz) as window_end
    from public.spending_challenges c
    where c.created_at >= v_from and c.created_at < v_to
      and not exists (select 1 from public.profiles p where p.id = c.user_id and p.is_admin)
  ),
  first_paid as (
    select p.user_id, min(p.paid_at) as paid_at
    from public._kpi_payments() p
    where p.status = 'paid'
    group by p.user_id
  )
  select jsonb_build_object(
           'started', count(*),
           'completed', count(*) filter (where ch.status = 'completed'),
           'conversion_base', count(*) filter (where ch.window_end <= now()),
           'converted', count(*) filter (
             where ch.window_end <= now()
               and fp.paid_at >= (ch.start_date::timestamp at time zone v_tz)
               and fp.paid_at < ch.window_end))
    into v_challenge
  from ch
  left join first_paid fp using (user_id);

  -- KPI 15 : satisfaction, toutes réponses reçues jusqu'à as_of (formulaires
  -- app et public), hors comptes admin.
  select jsonb_build_object(
           'responses', count(*),
           'responses_month', count(*) filter (where f.created_at >= v_from),
           'rating_count', count(f.rating),
           'rating_avg', round(avg(f.rating)::numeric, 2),
           'nps_count', count(f.nps),
           'promoters', count(*) filter (where f.nps >= 9),
           'detractors', count(*) filter (where f.nps <= 6))
    into v_satisfaction
  from public.beta_feedback f
  where f.created_at < v_asof
    and (f.user_id is null or not exists (select 1 from public.profiles p where p.id = f.user_id and p.is_admin));

  return jsonb_build_object(
    'month', to_char(v_m, 'YYYY-MM'),
    'as_of', v_asof,
    'is_current', v_is_current,
    'activation', v_activation,
    'active', v_active,
    'ai', v_ai,
    'revenue', v_revenue,
    'signups_daily', v_daily,
    'referral', v_referral,
    'challenge', v_challenge,
    'satisfaction', v_satisfaction);
end;
$$;

revoke all on function public._admin_usage_month(date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- API admin
-- ---------------------------------------------------------------------------

create or replace function public.admin_usage_kpis(p_month date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tz constant text := 'Africa/Libreville';
  v_m date;
  v_cohorts jsonb;
begin
  if not public.is_current_user_admin() then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;

  v_m := date_trunc('month', coalesce(p_month, (now() at time zone v_tz)::date))::date;

  -- KPI 8 : rétention par cohorte mensuelle d'inscription (6 derniers mois
  -- jusqu'au mois demandé). Une cellule n'est calculée que si toute la cohorte
  -- a dépassé la fenêtre : fin du mois + 14 j pour J7, + 37 j pour J30.
  with months as (
    select (v_m - make_interval(months => k))::date as m
    from generate_series(0, 5) k
  ),
  cohorts as (
    select mo.m,
           (mo.m::timestamp at time zone v_tz) as c_from,
           ((mo.m + interval '1 month')::timestamp at time zone v_tz) as c_to
    from months mo
  ),
  members as (
    select c.m, u.id, u.created_at
    from cohorts c
    join public._kpi_users() u on u.created_at >= c.c_from and u.created_at < c.c_to
  ),
  retained as (
    select mb.m,
           count(*) as signups,
           count(*) filter (where exists (
             select 1 from public._kpi_activity() a
             where a.user_id = mb.id
               and a.at >= mb.created_at + interval '7 days'
               and a.at < mb.created_at + interval '14 days')) as d7,
           count(*) filter (where exists (
             select 1 from public._kpi_activity() a
             where a.user_id = mb.id
               and a.at >= mb.created_at + interval '30 days'
               and a.at < mb.created_at + interval '37 days')) as d30
    from members mb
    group by mb.m
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'month', to_char(c.m, 'YYYY-MM'),
           'signups', coalesce(r.signups, 0),
           'd7', case when c.c_to + interval '14 days' <= now() then coalesce(r.d7, 0) end,
           'd30', case when c.c_to + interval '37 days' <= now() then coalesce(r.d30, 0) end)
           order by c.m), '[]'::jsonb)
    into v_cohorts
  from cohorts c
  left join retained r on r.m = c.m;

  return jsonb_build_object(
    'generated_at', now(),
    'current', public._admin_usage_month(v_m),
    'previous', public._admin_usage_month((v_m - interval '1 month')::date),
    'retention', v_cohorts);
end;
$$;

revoke all on function public.admin_usage_kpis(date) from public, anon;
grant execute on function public.admin_usage_kpis(date) to authenticated;
