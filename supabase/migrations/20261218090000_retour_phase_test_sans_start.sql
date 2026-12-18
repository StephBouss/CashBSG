-- Retour de la phase de test pour 1 mois et retrait de la formule Start
-- (décision du 18/12/2026).
--
-- 1. Phase de test réactivée jusqu'au 18/01/2027 : tout est ouvert, Pro est
--    offert, aucune formule n'est en vente. L'offre de fin de test suit
--    (même écart de 16 jours qu'avant : valable jusqu'au 03/02/2027).
-- 2. Formule Start (200 FCFA, offre de test du paiement) retirée :
--    - les comptes Start passent en Pro jusqu'à la fin du test ;
--    - un profil ne peut plus être en Start ;
--    - la ligne du catalogue reste, hors vente, uniquement parce que les
--      paiements Start déjà encaissés la référencent (payments_plan_fkey) ;
--    - has_paid_plan et prepare_payment ne connaissent plus Start.
-- 3. Paiement de test à 200 FCFA (app_settings.payment_test) retiré :
--    réglage supprimé, get_payment_test supprimée, prepare_payment simplifié.
--
-- Rollback (phase de test seulement) :
--   update public.app_settings set value = jsonb_set(value, '{enabled}', 'false'), updated_at = now()
--   where key = 'beta_test';

-- ---------------------------------------------------------------------------
-- 1. Phase de test : 1 mois
-- ---------------------------------------------------------------------------
update public.app_settings
set value = value
      || jsonb_build_object(
           'enabled', true,
           'ends_at', '2027-01-18T23:59:59+01:00',
           'offer_valid_until', '2027-02-03T23:59:59+01:00'
         ),
    updated_at = now()
where key = 'beta_test';

-- ---------------------------------------------------------------------------
-- 2. Formule Start retirée
-- ---------------------------------------------------------------------------
-- Comptes Start et comptes gratuits (hors admin) : Pro jusqu'à la fin du test.
-- Un accès payé qui court au-delà est conservé.
do $$
begin
  perform set_config('app.bypass_privilege_guard', 'on', true);

  update public.profiles
  set plan = 'pro',
      plan_expires_at = greatest(coalesce(plan_expires_at, now()), public.beta_test_ends_at())
  where plan = 'start';

  if public.beta_test_active() then
    update public.profiles
    set plan = 'pro', plan_expires_at = public.beta_test_ends_at()
    where not is_admin
      and public.effective_plan_for(id) = 'free';
  end if;

  perform set_config('app.bypass_privilege_guard', 'off', true);
end;
$$;

alter table public.profiles drop constraint if exists profiles_plan_check;
alter table public.profiles add constraint profiles_plan_check
  check (plan in ('free', 'essentiel', 'pro', 'business', 'duo'));

-- Hors vente et en fin de liste ; ordre d'avant Start pour les autres.
update public.plan_catalog set commercialisable = false, sort_order = 99 where plan = 'start';
update public.plan_catalog set sort_order = sort_order - 1
where plan in ('essentiel', 'pro', 'duo') and sort_order between 2 and 8;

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
-- 3. Paiement de test retiré
-- ---------------------------------------------------------------------------
delete from public.app_settings where key = 'payment_test';
drop function if exists public.get_payment_test();

-- prepare_payment : sans Start ni montant de test. Pendant la phase de test,
-- seuls les admins peuvent payer.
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
  if p_period = 'yearly' and coalesce(v_entry.price_annual_xaf, 0) <= 0 then
    raise exception 'Cette formule est proposée au mois uniquement.' using errcode = '22023';
  end if;

  -- Même règle stricte que effectivePlan() côté front.
  v_current := case
    when v_profile.plan <> 'free' and (v_profile.plan_expires_at is null or v_profile.plan_expires_at <= now())
      then 'free'
    else v_profile.plan
  end;
  v_rank_current := case v_current when 'free' then 0 when 'essentiel' then 1
                                   when 'pro' then 2 when 'business' then 2 when 'duo' then 3 else 0 end;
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

  insert into public.payments (user_id, plan, billing_period, months, amount_xaf, offer_code)
  values (p_user_id, p_plan, p_period, case when p_period = 'yearly' then 12 else 1 end, v_price, v_offer)
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.prepare_payment(uuid, text, text) from public, anon, authenticated;
grant execute on function public.prepare_payment(uuid, text, text) to service_role;
