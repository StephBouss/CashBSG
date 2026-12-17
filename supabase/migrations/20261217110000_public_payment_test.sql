-- Paiement de test ouvert à quelques testeurs (décision du 17/12/2026).
--
-- app_settings.payment_test = {"enabled": true, "amount_xaf": 200, "public": true}
-- - admins : comme avant, tout paiement est facturé amount_xaf (offre « test-admin ») ;
-- - public = true : tout compte connecté peut payer amount_xaf pour Essentiel
--   1 mois (offre « test »), une seule fois, même pendant la phase de test.
--
-- Le bouton de l'accueil n'apparaît que si enabled et public sont vrais
-- (lus via get_payment_test, sans connexion).
--
-- Fermer le test aux non-admins :
--   update public.app_settings set value = jsonb_set(value, '{public}', 'false'), updated_at = now()
--   where key = 'payment_test';
-- Couper complètement le test :
--   update public.app_settings set value = jsonb_set(value, '{enabled}', 'false'), updated_at = now()
--   where key = 'payment_test';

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

create or replace function public.get_payment_test()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'enabled', coalesce((value ->> 'enabled')::boolean, false),
    'amount_xaf', coalesce((value ->> 'amount_xaf')::integer, 0),
    'public', coalesce((value ->> 'public')::boolean, false)
  )
  from public.app_settings
  where key = 'payment_test';
$$;

revoke all on function public.get_payment_test() from public;
grant execute on function public.get_payment_test() to anon, authenticated;

update public.app_settings
set value = value || '{"public": true}'::jsonb, updated_at = now()
where key = 'payment_test';
