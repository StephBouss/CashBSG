-- Le compte administrateur ne peut plus payer de formule (décision du 27/12/2026).
--
-- 1. prepare_payment refuse tout paiement d'un compte admin (P0001, message
--    renvoyé tel quel par saspay-checkout). Les exceptions admin d'avant
--    (paiement pendant la phase de test, descente de formule) disparaissent :
--    elles servaient aux paiements de test, retirés le 18/12/2026.
-- 2. Les paiements admin encore en attente sont annulés. Au 27/12/2026 la
--    table payments ne contient aucun paiement admin : l'update ne touche rien
--    et reste là par sécurité.
--
-- Rollback : rejouer la définition de prepare_payment de
-- 20261218090000_retour_phase_test_sans_start.sql.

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
begin
  if p_period not in ('monthly', 'yearly') then
    raise exception 'Période de facturation invalide.' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
    raise exception 'Profil introuvable.';
  end if;
  -- Le compte administrateur ne souscrit jamais de formule.
  if coalesce(v_profile.is_admin, false) then
    raise exception 'Le compte administrateur ne peut pas payer de formule.' using errcode = 'P0001';
  end if;

  if public.beta_test_active() then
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
  if (v_rank_wanted < v_rank_current or (v_rank_wanted = v_rank_current and p_plan <> v_current)) then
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

update public.payments
set status = 'cancelled', updated_at = now()
where status = 'pending'
  and user_id in (select id from public.profiles where is_admin);
