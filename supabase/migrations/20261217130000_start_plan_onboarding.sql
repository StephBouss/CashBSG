-- Formule Start, choix de formule à l'inscription, email de confirmation de
-- paiement (décision du 17/12/2026).
--
-- 1. Formule « start » : 200 FCFA/mois, mensuelle uniquement (pas de prix
--    annuel), placée entre Gratuit et Essentiel.
-- 2. profiles.plan_chosen_at : null tant qu'un nouveau compte n'a pas choisi
--    sa formule ; l'app l'envoie alors sur la page de choix. Les comptes
--    existants sont marqués comme ayant déjà choisi. Rempli par le choix de
--    Gratuit (côté client, colonne non sensible) ou par un paiement réussi.
-- 3. payments.receipt_email_sent_at : l'email de confirmation n'est envoyé
--    qu'une fois, même si le retour et le webhook arrivent ensemble.
--
-- Rollback :
--   update public.plan_catalog set commercialisable = false where plan = 'start';
--   (les colonnes ajoutées sont sans effet si l'app ne les lit plus)

-- ---------------------------------------------------------------------------
-- 1. Formule Start
-- ---------------------------------------------------------------------------
alter table public.plan_catalog drop constraint if exists plan_catalog_plan_check;
alter table public.plan_catalog add constraint plan_catalog_plan_check
  check (plan in ('free', 'start', 'essentiel', 'pro', 'business', 'duo'));

alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles add constraint profiles_plan_check
  check (plan in ('free', 'start', 'essentiel', 'pro', 'business', 'duo'));

-- Start se range juste après Gratuit.
update public.plan_catalog set sort_order = sort_order + 1
where plan in ('essentiel', 'pro', 'duo') and sort_order < 9;

insert into public.plan_catalog
  (plan, sort_order, label, price_display, price_monthly_xaf, price_annual_xaf,
   ai_quota, ai_daily_limit, tracker_limit, savings_epargne_limit, savings_investissement_limit,
   goals_limit, history_days, history_window_months, export_enabled, reports_level,
   household_enabled, accounts_included, commercialisable)
values
  ('start', 1, 'Start', '200 FCFA/mois', 200, 0,
   15, 5, null, 2, 1,
   2, 90, 3, false, 'summary',
   false, 1, true)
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
  history_window_months = excluded.history_window_months,
  export_enabled = excluded.export_enabled,
  reports_level = excluded.reports_level,
  household_enabled = excluded.household_enabled,
  accounts_included = excluded.accounts_included,
  commercialisable = excluded.commercialisable;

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
      and p.plan in ('start', 'essentiel', 'pro', 'business', 'duo')
      and p.plan_expires_at is not null
      and p.plan_expires_at > now()
  );
$$;

-- ---------------------------------------------------------------------------
-- 2. Choix de formule à l'inscription
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists plan_chosen_at timestamptz;
update public.profiles set plan_chosen_at = now() where plan_chosen_at is null;

-- ---------------------------------------------------------------------------
-- 3. Email de confirmation de paiement
-- ---------------------------------------------------------------------------
alter table public.payments add column if not exists receipt_email_sent_at timestamptz;

-- Paiement réussi : la formule est activée et le choix de formule est fait.
create or replace function public.mark_payment_paid(p_payment_id uuid, p_transaction_id text, p_charged numeric, p_net numeric, p_currency text)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_grant record;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'Paiement introuvable.';
  end if;

  -- Idempotent : un webhook rejoué ou un double retour n'active rien de plus.
  if v_payment.status = 'paid' then
    return v_payment.plan_expires_at;
  end if;

  select * into v_grant
  from public.grant_paid_plan(v_payment.user_id, v_payment.plan, v_payment.months, v_payment.id, 'payment');

  update public.payments
  set status = 'paid',
      provider_transaction_id = p_transaction_id,
      charged = p_charged,
      net_amount = p_net,
      currency = coalesce(p_currency, currency),
      plan_expires_at = v_grant.expires_at,
      paid_at = now(),
      updated_at = now()
  where id = p_payment_id;

  update public.profiles set plan_chosen_at = coalesce(plan_chosen_at, now())
  where id = v_payment.user_id;

  return v_grant.expires_at;
end;
$$;

revoke all on function public.mark_payment_paid(uuid, text, numeric, numeric, text) from public, anon, authenticated;
grant execute on function public.mark_payment_paid(uuid, text, numeric, numeric, text) to service_role;

-- ---------------------------------------------------------------------------
-- 4. prepare_payment : rang de Start, pas d'annuel sans prix annuel
--    (reprend 20261217110000_public_payment_test.sql).
-- ---------------------------------------------------------------------------
create or replace function public.prepare_payment(p_user_id uuid, p_plan text, p_period text)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.plan_catalog%rowtype;
  v_profile public.profiles%rowtype;
  v_current text;
  v_rank_current integer;
  v_rank_wanted integer;
  v_settings jsonb;
  v_user_created timestamptz;
  v_price integer;
  v_offer text;
  v_pct integer;
  v_used integer;
  v_row public.payments;
  v_admin boolean;
  v_test jsonb;
  v_test_on boolean;
  v_test_public boolean;
begin
  if p_period not in ('monthly', 'yearly') then
    raise exception 'Période de facturation invalide.' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
    raise exception 'Profil introuvable.';
  end if;
  v_admin := coalesce(v_profile.is_admin, false);

  select s.value into v_test from public.app_settings s where s.key = 'payment_test';
  v_test_on := v_test is not null and coalesce((v_test ->> 'enabled')::boolean, false)
               and coalesce((v_test ->> 'amount_xaf')::integer, 0) > 0;
  v_test_public := v_test_on and coalesce((v_test ->> 'public')::boolean, false);

  -- Testeurs non admins : uniquement Essentiel mensuel, un seul paiement de test réussi.
  if not v_admin and v_test_public then
    if p_plan <> 'essentiel' or p_period <> 'monthly' then
      raise exception 'Le paiement de test concerne uniquement la formule Essentiel (1 mois).' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.payments
               where user_id = p_user_id and status = 'paid' and offer_code = 'test') then
      raise exception 'Vous avez déjà effectué le paiement de test. Merci !' using errcode = 'P0001';
    end if;
  end if;

  if public.beta_test_active() and not v_admin and not v_test_public then
    raise exception 'Aucune formule n''est en vente pendant la phase de test.' using errcode = 'P0001';
  end if;

  select * into v_entry from public.plan_catalog where plan = p_plan;
  if not found or not v_entry.commercialisable or v_entry.price_monthly_xaf <= 0 then
    raise exception 'Cette formule n''est pas disponible.' using errcode = '22023';
  end if;
  if p_period = 'yearly' and coalesce(v_entry.price_annual_xaf, 0) <= 0 then
    raise exception 'Cette formule est proposée au mois uniquement.' using errcode = '22023';
  end if;

  -- Même règle stricte que effectivePlan() côté front.
  v_current := case
    when v_profile.plan <> 'free' and (v_profile.plan_expires_at is null or v_profile.plan_expires_at <= now())
      then 'free'
    else v_profile.plan
  end;
  v_rank_current := case v_current when 'free' then 0 when 'start' then 1 when 'essentiel' then 2
                                   when 'pro' then 3 when 'business' then 3 when 'duo' then 4 else 0 end;
  v_rank_wanted := case p_plan when 'start' then 1 when 'essentiel' then 2 when 'pro' then 3
                               when 'duo' then 4 else 0 end;
  -- Montée en gamme ou renouvellement de la même formule ; pas de descente
  -- tant que la formule actuelle court.
  if not v_admin and (v_rank_wanted < v_rank_current or (v_rank_wanted = v_rank_current and p_plan <> v_current)) then
    raise exception 'Cette formule est inférieure à votre formule actuelle.' using errcode = '22023';
  end if;

  v_price := case when p_period = 'yearly' then v_entry.price_annual_xaf else v_entry.price_monthly_xaf end;

  -- Remise de fin de test : mensuel uniquement, sur les premiers paiements.
  if p_period = 'monthly' then
    select s.value into v_settings from public.app_settings s where s.key = 'beta_test';
    if v_settings is not null and coalesce((v_settings ->> 'enabled')::boolean, false)
       and now() > (v_settings ->> 'ends_at')::timestamptz
       and now() <= (v_settings ->> 'offer_valid_until')::timestamptz
       and p_plan in (select jsonb_array_elements_text(v_settings -> 'offer_plans'))
    then
      select u.created_at into v_user_created from auth.users u where u.id = p_user_id;
      v_pct := (v_settings ->> 'offer_discount_pct')::integer;
      select count(*)::int into v_used
      from public.payments
      where user_id = p_user_id and status = 'paid' and offer_code like 'beta%';
      if v_user_created <= (v_settings ->> 'ends_at')::timestamptz
         and v_used < coalesce((v_settings ->> 'offer_months')::integer, 0)
         and v_pct between 1 and 99
      then
        v_price := (round(v_price * (100 - v_pct) / 100.0 / 50) * 50)::integer;
        v_offer := 'beta' || v_pct;
      end if;
    end if;
  end if;

  -- Montant de test (app_settings.payment_test) : admins, et tous les comptes
  -- quand « public » est vrai (Essentiel mensuel seulement, voir plus haut).
  if v_test_on and (v_admin or v_test_public) then
    v_price := (v_test ->> 'amount_xaf')::integer;
    v_offer := case when v_admin then 'test-admin' else 'test' end;
  end if;

  insert into public.payments (user_id, plan, billing_period, months, amount_xaf, offer_code)
  values (p_user_id, p_plan, p_period, case when p_period = 'yearly' then 12 else 1 end, v_price, v_offer)
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.prepare_payment(uuid, text, text) from public, anon, authenticated;
grant execute on function public.prepare_payment(uuid, text, text) to service_role;
