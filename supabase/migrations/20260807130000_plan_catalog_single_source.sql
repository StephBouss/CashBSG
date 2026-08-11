-- IC-010 (CAHIER_CORRECTIONS_POST_AUDIT_IWADU_CASH_CLAUDE_CODE.md) — Fait de
-- `plan_catalog` la seule source de vérité EXÉCUTABLE des prix/quotas.
--
-- Constat : plan_catalog (P1.1) est déjà lu par les fonctions serveur qui
-- appliquent une limite, mais `src/lib/plan.ts` reste une seconde table de
-- valeurs (PLAN_PRICES, AI_MESSAGE_QUOTA, TRACKER_ENTRY_LIMIT,
-- SAVINGS_ACCOUNT_LIMIT) affichée par UpgradePage/AIAdvisorChat/TrackerPage/
-- SavingsSection, "synchronisation vérifiée par un test" plutôt que
-- structurellement impossible à faire diverger. `price_display` (texte
-- libre) n'est pas une donnée de calcul exploitable pour un prix annuel.
--
-- Corrige aussi deux bugs de valeur relevés par l'audit dans la même
-- migration (éviter de retoucher deux fois cette table) :
-- - enforce_tracker_limit() comptait TOUTES les lignes Tracker depuis
--   toujours (aucune borne de date), pas les créations du mois civil — un
--   compte Free épuisait définitivement son quota au lieu d'un quota mensuel
--   (IC-021).
-- - ai_quota Free valait 25 et tracker_limit Free valait 5 : décision
--   produit section 3 du cahier = 10 questions IA/mois et 50 dépenses
--   Tracker/mois civil pour Free (IC-021) ; Pro passe de 15 000 à
--   9 000 FCFA/mois (50 000/90 000 annuel pour Essentiel/Pro) (IC-022).
--
-- Rollback :
--   alter table public.plan_catalog drop column price_monthly_xaf, drop column price_annual_xaf;
--   update public.plan_catalog set ai_quota = 25, tracker_limit = 5 where plan = 'free';
--   update public.plan_catalog set price_display = '15 000 FCFA/mois' where plan = 'pro';
--   -- puis restaurer enforce_tracker_limit() dans sa version 20260806120000 (sans borne de date)

alter table public.plan_catalog
  add column price_monthly_xaf numeric,
  add column price_annual_xaf numeric;

update public.plan_catalog set price_monthly_xaf = 0, price_annual_xaf = 0 where plan = 'free';
update public.plan_catalog set price_monthly_xaf = 5000, price_annual_xaf = 50000, ai_quota = 100 where plan = 'essentiel';
update public.plan_catalog set price_monthly_xaf = 9000, price_annual_xaf = 90000, price_display = '9 000 FCFA/mois', ai_quota = 1000 where plan = 'pro';
update public.plan_catalog set price_monthly_xaf = 25000, price_annual_xaf = 250000 where plan = 'business';

-- Free : décision produit section 3 (10 questions IA/mois, 50 dépenses
-- Tracker/mois civil — pas 50 lignes à vie, voir fix du trigger ci-dessous).
update public.plan_catalog set ai_quota = 10, tracker_limit = 50 where plan = 'free';

alter table public.plan_catalog
  alter column price_monthly_xaf set not null,
  alter column price_annual_xaf set not null;

-- IC-021 — le plafond Tracker doit se réinitialiser chaque mois civil, pas
-- épuiser un quota à vie : seules les entrées créées depuis le 1er du mois
-- courant comptent (l'archivage/soft-delete d'une des 50 ne rend jamais
-- artificiellement du quota dans le même mois, puisqu'on compte les lignes
-- créées, pas les lignes actives).
create or replace function public.enforce_tracker_limit()
returns trigger
language plpgsql
as $$
declare
  v_plan text;
  v_limit integer;
  v_count integer;
begin
  if new.source <> 'tracker' then
    return new;
  end if;

  v_plan := public.effective_plan();
  select tracker_limit into v_limit from public.plan_catalog where plan = v_plan;

  if v_limit is not null then
    select count(*) into v_count
    from public.expenses
    where user_id = new.user_id and source = 'tracker'
      and created_at >= date_trunc('month', now());

    if v_count >= v_limit then
      raise exception 'Limite de % entrées du Tracker atteinte pour votre formule ce mois-ci.', v_limit;
    end if;
  end if;

  return new;
end;
$$;
