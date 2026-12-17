-- Paiement en ligne SasPay (checkout hébergé) : remplace la demande manuelle
-- côté client. L'activation par un admin (admin_activate_upgrade) reste
-- possible et partage désormais le même cœur d'activation.
--
-- Flux : la fonction Edge saspay-checkout appelle prepare_payment() (prix
-- recalculé ici, jamais fourni par le client), crée la session SasPay et
-- redirige le client. Le retour (saspay-confirm) ou le webhook
-- (saspay-webhook) relisent l'état réel chez SasPay puis appellent
-- mark_payment_paid(), idempotente : une formule n'est activée qu'une fois
-- par paiement.
--
-- - Frais : mode ADD_ON, le client paie les frais SasPay en plus du prix.
-- - Remise testeurs : sur les `offer_months` premiers paiements mensuels
--   effectués pendant la validité de l'offre (décision du 17/12/2026).
-- - Rien n'est en vente pendant la phase de test, sauf pour les comptes admin
--   (test réel du parcours, décision du 17/12/2026) : un admin peut alors
--   acheter n'importe quelle formule en vente, même inférieure à son accès.
--
-- Rollback :
--   drop function if exists public.mark_payment_paid(uuid, text, numeric, numeric, text);
--   drop function if exists public.prepare_payment(uuid, text, text);
--   drop table if exists public.payments;
--   alter table public.free_month_credits drop column if exists applied_payment_id;
--   puis recréer admin_activate_upgrade depuis 20261208090000_growth_referral_challenge.sql
--   et drop function if exists public.grant_paid_plan(uuid, text, integer, uuid, text);

-- ---------------------------------------------------------------------------
-- 1) Paiements
-- ---------------------------------------------------------------------------

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null references public.plan_catalog(plan),
  billing_period text not null check (billing_period in ('monthly', 'yearly')),
  months integer not null check (months between 1 and 24),
  amount_xaf integer not null check (amount_xaf > 0),
  offer_code text,
  provider text not null default 'saspay',
  provider_session_id text unique,
  checkout_url text,
  provider_transaction_id text unique,
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'expired', 'cancelled')),
  -- Ce que le payeur a déboursé (frais compris) et ce qui revient à Iwadu.
  charged numeric(14, 2),
  net_amount numeric(14, 2),
  currency text not null default 'XAF',
  plan_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists payments_user_created_idx on public.payments (user_id, created_at desc);
create index if not exists payments_pending_idx on public.payments (created_at) where status = 'pending';

alter table public.payments enable row level security;

-- Le client lit ses paiements ; aucune écriture côté client (service_role seul).
drop policy if exists payments_select_own on public.payments;
create policy payments_select_own on public.payments
  for select using (auth.uid() = user_id);

drop policy if exists payments_select_admin on public.payments;
create policy payments_select_admin on public.payments
  for select using (public.is_current_user_admin());

revoke insert, update, delete on public.payments from anon, authenticated;

-- Les mois offerts peuvent être consommés par un paiement en ligne.
alter table public.free_month_credits add column if not exists applied_payment_id uuid;

-- ---------------------------------------------------------------------------
-- 2) Cœur d'activation, partagé par l'admin et le paiement en ligne
-- ---------------------------------------------------------------------------
-- Prolonge si la même formule est encore active, consomme les mois offerts,
-- pose le tarif fondateur, récompense le parrain, notifie le client.
-- p_source : 'request' (demande validée par un admin) ou 'payment'.

create or replace function public.grant_paid_plan(
  p_user_id uuid,
  p_plan text,
  p_months integer,
  p_ref uuid,
  p_source text
)
returns table (expires_at timestamptz, credits integer, founder boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_credits integer := 0;
  v_base timestamptz;
  v_expires timestamptz;
  v_founder boolean := false;
  v_referral public.referrals%rowtype;
begin
  if p_source not in ('request', 'payment') then
    raise exception 'Source d''activation inconnue.';
  end if;
  if p_months < 1 or p_months > 24 then
    raise exception 'Durée invalide (1 à 24 mois).';
  end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Profil introuvable.';
  end if;

  -- Mois offerts en attente : verrouillés puis consommés ici.
  perform 1 from public.free_month_credits
  where user_id = p_user_id and applied_at is null
  for update;
  select count(*)::int into v_credits
  from public.free_month_credits
  where user_id = p_user_id and applied_at is null;

  v_base := now();
  if v_profile.plan = p_plan and v_profile.plan_expires_at > now() then
    v_base := v_profile.plan_expires_at;
  end if;
  v_expires := v_base + make_interval(months => p_months + v_credits);

  if not v_profile.founder_price_locked then
    select f.enabled and f.remaining_slots > 0 into v_founder from public.get_founder_offer() f;
  end if;

  perform set_config('app.bypass_privilege_guard', 'on', true);
  update public.profiles
  set plan = p_plan,
      plan_expires_at = v_expires,
      founder_price_locked = founder_price_locked or coalesce(v_founder, false)
  where id = p_user_id;
  perform set_config('app.bypass_privilege_guard', 'off', true);

  if v_credits > 0 then
    update public.referrals r
    set status = 'rewarded', rewarded_at = now()
    from public.free_month_credits c
    where c.user_id = p_user_id and c.applied_at is null
      and c.referral_id = r.id and r.status = 'converted';

    update public.free_month_credits
    set applied_at = now(),
        applied_request_id = case when p_source = 'request' then p_ref end,
        applied_payment_id = case when p_source = 'payment' then p_ref end
    where user_id = p_user_id and applied_at is null;
  end if;

  -- Le compte activé était un filleul : son parrain gagne un mois.
  select * into v_referral from public.referrals
  where referred_id = p_user_id and status = 'signed_up'
  for update;
  if found then
    update public.referrals set status = 'converted', converted_at = now() where id = v_referral.id;

    insert into public.free_month_credits (user_id, source, referral_id, reason)
    values (v_referral.referrer_id, 'referral', v_referral.id, 'Parrainage converti')
    on conflict (referral_id) do nothing;

    insert into public.notifications (user_id, type, title, message, dedupe_key)
    values (
      v_referral.referrer_id,
      'referral_converted',
      'Vous avez gagné un mois offert',
      'Votre filleul est passé à une formule payante. Un mois offert sera ajouté à votre prochain renouvellement.',
      'referral_converted_' || v_referral.id
    )
    on conflict (user_id, dedupe_key) do nothing;
  end if;

  insert into public.notifications (user_id, type, title, message, dedupe_key)
  values (
    p_user_id,
    'plan_activated',
    'Votre formule est activée',
    'Votre formule ' || coalesce((select label from public.plan_catalog where plan = p_plan), p_plan)
      || ' est active jusqu''au ' || to_char(v_expires at time zone 'Africa/Libreville', 'DD/MM/YYYY') || '.'
      || case when v_credits = 1 then ' Votre mois offert a été ajouté.'
              when v_credits > 1 then ' Vos ' || v_credits || ' mois offerts ont été ajoutés.'
              else '' end
      || case when coalesce(v_founder, false) then ' Vous bénéficiez du tarif fondateur, bloqué à vie.' else '' end
      || ' Merci !',
    'plan_activated_' || p_ref
  )
  on conflict (user_id, dedupe_key) do nothing;

  return query select v_expires, v_credits, coalesce(v_founder, false);
end;
$$;

revoke all on function public.grant_paid_plan(uuid, text, integer, uuid, text) from public, anon, authenticated;

-- L'activation admin garde son comportement, via le cœur commun.
create or replace function public.admin_activate_upgrade(p_request_id uuid, p_months integer default null)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.upgrade_requests%rowtype;
  v_months integer;
  v_grant record;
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

  select * into v_grant from public.grant_paid_plan(v_req.user_id, v_req.requested_plan, v_months, v_req.id, 'request');

  update public.upgrade_requests
  set status = 'validee', processed_at = now(), processed_by = auth.uid()
  where id = p_request_id;

  insert into public.admin_audit_log (admin_id, action)
  values (auth.uid(), 'activation_formule:' || v_req.id || ':' || v_req.requested_plan || ':' || v_months || 'm'
          || case when v_grant.credits > 0 then ':+' || v_grant.credits || 'offert' else '' end
          || case when v_grant.founder then ':fondateur' else '' end);

  return v_grant.expires_at;
end;
$$;

revoke execute on function public.admin_activate_upgrade(uuid, integer) from public, anon;
grant execute on function public.admin_activate_upgrade(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Préparation d'un paiement : formule autorisée et prix calculé ici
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
begin
  if p_period not in ('monthly', 'yearly') then
    raise exception 'Période de facturation invalide.' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
    raise exception 'Profil introuvable.';
  end if;
  v_admin := coalesce(v_profile.is_admin, false);

  if public.beta_test_active() and not v_admin then
    raise exception 'Aucune formule n''est en vente pendant la phase de test.' using errcode = 'P0001';
  end if;

  select * into v_entry from public.plan_catalog where plan = p_plan;
  if not found or not v_entry.commercialisable or v_entry.price_monthly_xaf <= 0 then
    raise exception 'Cette formule n''est pas disponible.' using errcode = '22023';
  end if;

  -- Même règle stricte que effectivePlan() côté front.
  v_current := case
    when v_profile.plan <> 'free' and (v_profile.plan_expires_at is null or v_profile.plan_expires_at <= now())
      then 'free'
    else v_profile.plan
  end;
  v_rank_current := case v_current when 'free' then 0 when 'essentiel' then 1 when 'pro' then 2
                                   when 'business' then 2 when 'duo' then 3 else 0 end;
  v_rank_wanted := case p_plan when 'essentiel' then 1 when 'pro' then 2 when 'duo' then 3 else 0 end;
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
      where user_id = p_user_id and status = 'paid' and offer_code is not null;
      if v_user_created <= (v_settings ->> 'ends_at')::timestamptz
         and v_used < coalesce((v_settings ->> 'offer_months')::integer, 0)
         and v_pct between 1 and 99
      then
        v_price := (round(v_price * (100 - v_pct) / 100.0 / 50) * 50)::integer;
        v_offer := 'beta' || v_pct;
      end if;
    end if;
  end if;

  insert into public.payments (user_id, plan, billing_period, months, amount_xaf, offer_code)
  values (p_user_id, p_plan, p_period, case when p_period = 'yearly' then 12 else 1 end, v_price, v_offer)
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.prepare_payment(uuid, text, text) from public, anon, authenticated;
grant execute on function public.prepare_payment(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 4) Paiement confirmé par SasPay : activation unique
-- ---------------------------------------------------------------------------

create or replace function public.mark_payment_paid(
  p_payment_id uuid,
  p_transaction_id text,
  p_charged numeric,
  p_net numeric,
  p_currency text
)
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

  return v_grant.expires_at;
end;
$$;

revoke all on function public.mark_payment_paid(uuid, text, numeric, numeric, text) from public, anon, authenticated;
grant execute on function public.mark_payment_paid(uuid, text, numeric, numeric, text) to service_role;
