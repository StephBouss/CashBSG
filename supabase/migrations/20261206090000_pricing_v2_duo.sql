-- Grille d'abonnements v2 (Phase 1) — docs : iwadu-cash-nouvelle-grille-abonnements.md
--
-- - Prix : Essentiel 2 500 / Pro 5 000 / Duo 7 500 FCFA par mois (annuel = 10 mois).
-- - Business retiré de la vente (commercialisable = false), ligne conservée.
-- - Nouveau plan `duo`, créé HORS VENTE (commercialisable = false) : l'espace
--   foyer arrive en Phase 3, on ne vend pas un partenaire qu'on ne peut pas
--   encore inviter. Mise en vente à la fin de la Phase 3 :
--     update public.plan_catalog set commercialisable = true where plan = 'duo';
-- - Tracker illimité pour tous (tracker_limit = NULL).
-- - Historique en jours glissants par plan (history_days) au lieu d'une
--   fenêtre unique « Free vs payant » : Free 30 j, Essentiel 365 j, Pro/Duo complet.
--   Les données ne sont jamais supprimées, seulement masquées à la lecture
--   ligne à ligne (les agrégats serveur restent complets, cf. financial_summary).
-- - Export CSV des transactions réservé aux plans export_enabled (Pro/Duo).
--   L'export JSON complet (export_my_data) reste ouvert à tous : c'est le
--   droit d'accès/portabilité de la loi n°025/2023.
-- - Tarif fondateur : app_settings.founder_pricing + profiles.founder_price_locked,
--   posé à l'activation tant que les places restent disponibles.
-- - Période de facturation demandée (monthly/yearly) sur upgrade_requests.
--
-- Colonnes du document → colonnes réelles (pas de doublon) :
--   ai_questions_per_month → ai_quota ; tracker_entries_per_month → tracker_limit ;
--   savings_accounts → savings_epargne_limit ; investment_accounts →
--   savings_investissement_limit ; goals → goals_limit ; is_for_sale →
--   commercialisable. history_window_months est remplacée par history_days
--   (conservée, plus lue).
--
-- Rollback : restaurer les valeurs du catalogue (20260807130000, 20260811090000,
-- 20260811100000), recréer history_window_start() et les 3 policies
-- *_history_by_plan de 20260806120000, puis
--   drop function if exists public.export_my_transactions();
--   drop function if exists public.get_founder_offer();
--   drop table if exists public.app_settings;
--   alter table public.upgrade_requests drop column if exists billing_period;
--   alter table public.profiles drop column if exists founder_price_locked;
--   alter table public.plan_catalog drop column if exists ai_daily_limit, ..., accounts_included;

-- ---------------------------------------------------------------------------
-- 1) Plan `duo` autorisé partout
-- ---------------------------------------------------------------------------
alter table public.plan_catalog drop constraint if exists plan_catalog_plan_check;
alter table public.plan_catalog add constraint plan_catalog_plan_check
  check (plan in ('free', 'essentiel', 'pro', 'business', 'duo'));

alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles add constraint profiles_plan_check
  check (plan in ('free', 'essentiel', 'pro', 'business', 'duo'));

create or replace function public.has_paid_plan()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.plan in ('essentiel', 'pro', 'business', 'duo')
      and p.plan_expires_at is not null
      and p.plan_expires_at > now()
  );
$$;

-- ---------------------------------------------------------------------------
-- 2) Nouvelles colonnes du catalogue
-- ---------------------------------------------------------------------------
alter table public.plan_catalog
  add column if not exists ai_daily_limit integer,
  add column if not exists history_days integer,
  add column if not exists export_enabled boolean not null default false,
  add column if not exists reports_level text not null default 'summary',
  add column if not exists household_enabled boolean not null default false,
  add column if not exists accounts_included integer not null default 1;

alter table public.plan_catalog drop constraint if exists plan_catalog_reports_level_check;
alter table public.plan_catalog add constraint plan_catalog_reports_level_check
  check (reports_level in ('summary', 'monthly', 'advanced'));

insert into public.plan_catalog
  (plan, sort_order, label, price_display, price_monthly_xaf, price_annual_xaf,
   ai_quota, ai_daily_limit, tracker_limit, savings_epargne_limit, savings_investissement_limit,
   goals_limit, history_days, export_enabled, reports_level, household_enabled, accounts_included,
   commercialisable)
values
  ('free',      0, 'Gratuit',   'Gratuit',         0,    0,     5,   5, null, 1,    1,    1,    30,   false, 'summary',  false, 1, true),
  ('essentiel', 1, 'Essentiel', '2 500 FCFA/mois', 2500, 25000, 50,  20, null, 3,    1,    5,    365,  false, 'monthly',  false, 1, true),
  ('pro',       2, 'Pro',       '5 000 FCFA/mois', 5000, 50000, 200, 20, null, null, null, null, null, true,  'advanced', false, 1, true),
  ('duo',       3, 'Duo',       '7 500 FCFA/mois', 7500, 75000, 200, 20, null, null, null, null, null, true,  'advanced', true,  2, false)
on conflict (plan) do update set
  sort_order = excluded.sort_order,
  label = excluded.label,
  price_display = excluded.price_display,
  price_monthly_xaf = excluded.price_monthly_xaf,
  price_annual_xaf = excluded.price_annual_xaf,
  ai_quota = excluded.ai_quota,
  ai_daily_limit = excluded.ai_daily_limit,
  tracker_limit = excluded.tracker_limit,
  savings_epargne_limit = excluded.savings_epargne_limit,
  savings_investissement_limit = excluded.savings_investissement_limit,
  goals_limit = excluded.goals_limit,
  history_days = excluded.history_days,
  export_enabled = excluded.export_enabled,
  reports_level = excluded.reports_level,
  household_enabled = excluded.household_enabled,
  accounts_included = excluded.accounts_included,
  commercialisable = excluded.commercialisable;

-- Business : retiré de la vente, droits inchangés pour d'éventuels titulaires.
update public.plan_catalog set
  sort_order = 9,
  label = 'Business (ancien)',
  commercialisable = false,
  ai_daily_limit = 20,
  tracker_limit = null,
  history_days = null,
  export_enabled = true,
  reports_level = 'advanced'
where plan = 'business';

-- ---------------------------------------------------------------------------
-- 3) Historique en jours glissants par plan effectif
-- ---------------------------------------------------------------------------
-- NULL = historique complet. Lu par les policies *_history_by_plan.
create or replace function public.history_window_start()
returns date
language sql
stable
security definer
set search_path = public
as $$
  select case
    when c.history_days is null then null
    else (now() at time zone 'Africa/Libreville')::date - c.history_days
  end
  from public.plan_catalog c
  where c.plan = coalesce(public.effective_plan(), 'free');
$$;

revoke execute on function public.history_window_start() from public, anon;
grant execute on function public.history_window_start() to authenticated, service_role;

drop policy if exists "expenses_history_by_plan" on public.expenses;
create policy "expenses_history_by_plan" on public.expenses for select using (
  auth.uid() = user_id
  and deleted_at is null
  and (public.history_window_start() is null or date_echeance >= public.history_window_start())
);

drop policy if exists "incomes_history_by_plan" on public.incomes;
create policy "incomes_history_by_plan" on public.incomes for select using (
  auth.uid() = user_id
  and deleted_at is null
  and (public.history_window_start() is null or date >= public.history_window_start())
);

drop policy if exists "savings_movements_history_by_plan" on public.savings_movements;
create policy "savings_movements_history_by_plan" on public.savings_movements for select using (
  auth.uid() = user_id
  and deleted_at is null
  and (public.history_window_start() is null or date >= public.history_window_start())
);

-- ---------------------------------------------------------------------------
-- 4) Export CSV des transactions : réservé aux plans export_enabled
-- ---------------------------------------------------------------------------
create or replace function public.export_my_transactions()
returns table (
  kind text,
  jour date,
  libelle text,
  montant numeric,
  categorie text,
  statut text,
  date_paiement date,
  source text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Non authentifié.' using errcode = '42501';
  end if;
  if not coalesce((select c.export_enabled from public.plan_catalog c where c.plan = public.effective_plan()), false) then
    raise exception 'L''export CSV est inclus dans les formules Pro et Duo.' using errcode = 'P0001';
  end if;

  return query
    select 'revenu'::text, i.date, i.nom, i.montant, cat.nom, null::text, null::date, null::text
    from public.incomes i
    left join public.categories cat on cat.id = i.category_id
    where i.user_id = v_uid and i.deleted_at is null
    union all
    select 'depense'::text, e.date_echeance, e.nom, e.montant, cat.nom, e.statut, e.date_paiement::date, e.source
    from public.expenses e
    left join public.categories cat on cat.id = e.category_id
    where e.user_id = v_uid and e.deleted_at is null
    order by 2, 1;
end;
$$;

revoke execute on function public.export_my_transactions() from public, anon;
grant execute on function public.export_my_transactions() to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Tarif fondateur et période de facturation
-- ---------------------------------------------------------------------------
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
-- Aucune policy : lecture et écriture uniquement via fonctions security definer.

insert into public.app_settings (key, value)
values ('founder_pricing', '{"enabled": true, "limit": 500}')
on conflict (key) do nothing;

alter table public.profiles add column if not exists founder_price_locked boolean not null default false;

alter table public.upgrade_requests
  add column if not exists billing_period text not null default 'monthly';
alter table public.upgrade_requests drop constraint if exists upgrade_requests_billing_period_check;
alter table public.upgrade_requests add constraint upgrade_requests_billing_period_check
  check (billing_period in ('monthly', 'yearly'));

-- Lisible par tous (page tarifs publique) : état de l'offre, jamais l'identité des fondateurs.
create or replace function public.get_founder_offer()
returns table (enabled boolean, total_slots integer, remaining_slots integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce((s.value ->> 'enabled')::boolean, false),
    coalesce((s.value ->> 'limit')::integer, 0),
    greatest(coalesce((s.value ->> 'limit')::integer, 0)
             - (select count(*) from public.profiles where founder_price_locked)::integer, 0)
  from public.app_settings s
  where s.key = 'founder_pricing';
$$;

grant execute on function public.get_founder_offer() to anon, authenticated;

-- founder_price_locked rejoint les champs que le client ne peut pas modifier.
create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() <> 'service_role'
     and coalesce(current_setting('app.bypass_privilege_guard', true), 'off') <> 'on' then
    new.is_admin             := old.is_admin;
    new.plan                 := old.plan;
    new.plan_expires_at      := old.plan_expires_at;
    new.founder_price_locked := old.founder_price_locked;
  end if;
  return new;
end;
$$;

create or replace function public.protect_profile_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    new.is_admin             := false;
    new.plan                 := 'free';
    new.plan_expires_at      := null;
    new.founder_price_locked := false;
  end if;
  return new;
end;
$$;

-- Activation : durée par défaut tirée de la période demandée, et pose du
-- tarif fondateur tant qu'il reste des places.
drop function if exists public.admin_activate_upgrade(uuid, integer);
create or replace function public.admin_activate_upgrade(p_request_id uuid, p_months integer default null)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.upgrade_requests%rowtype;
  v_profile public.profiles%rowtype;
  v_months integer;
  v_base timestamptz;
  v_expires timestamptz;
  v_founder boolean := false;
begin
  if not public.is_current_user_admin() then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;

  select * into v_req from public.upgrade_requests where id = p_request_id for update;
  if not found then
    raise exception 'Demande introuvable.';
  end if;
  if v_req.status <> 'en_attente' then
    raise exception 'Cette demande a déjà été traitée.';
  end if;

  v_months := coalesce(p_months, case when v_req.billing_period = 'yearly' then 12 else 1 end);
  if v_months < 1 or v_months > 24 then
    raise exception 'Durée invalide (1 à 24 mois).';
  end if;

  select * into v_profile from public.profiles where id = v_req.user_id for update;

  v_base := now();
  if v_profile.plan = v_req.requested_plan and v_profile.plan_expires_at > now() then
    v_base := v_profile.plan_expires_at;
  end if;
  v_expires := v_base + make_interval(months => v_months);

  if not v_profile.founder_price_locked then
    select f.enabled and f.remaining_slots > 0 into v_founder from public.get_founder_offer() f;
  end if;

  perform set_config('app.bypass_privilege_guard', 'on', true);
  update public.profiles
  set plan = v_req.requested_plan,
      plan_expires_at = v_expires,
      founder_price_locked = founder_price_locked or coalesce(v_founder, false)
  where id = v_req.user_id;
  perform set_config('app.bypass_privilege_guard', 'off', true);

  update public.upgrade_requests
  set status = 'validee', processed_at = now(), processed_by = auth.uid()
  where id = p_request_id;

  insert into public.admin_audit_log (admin_id, action)
  values (auth.uid(), 'activation_formule:' || v_req.id || ':' || v_req.requested_plan || ':' || v_months || 'm'
          || case when coalesce(v_founder, false) then ':fondateur' else '' end);

  insert into public.notifications (user_id, type, title, message, dedupe_key)
  values (
    v_req.user_id,
    'plan_activated',
    'Votre formule est activée',
    'Votre formule ' || coalesce((select label from public.plan_catalog where plan = v_req.requested_plan), v_req.requested_plan)
      || ' est active jusqu''au ' || to_char(v_expires at time zone 'Africa/Libreville', 'DD/MM/YYYY') || '.'
      || case when coalesce(v_founder, false) then ' Vous bénéficiez du tarif fondateur, bloqué à vie.' else '' end
      || ' Merci !',
    'plan_activated_' || v_req.id
  )
  on conflict (user_id, dedupe_key) do nothing;

  return v_expires;
end;
$$;

revoke execute on function public.admin_activate_upgrade(uuid, integer) from public, anon;
grant execute on function public.admin_activate_upgrade(uuid, integer) to authenticated;
