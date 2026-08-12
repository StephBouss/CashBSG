-- C6.1 (CORRECTIONS-IWADU-CASH.md) — Plafond d'objectifs financiers par plan.
--
-- Constat : `canAccessGoals()` (src/lib/plan.ts) bloque aujourd'hui la
-- totalité de la page Objectifs pour Free (gating désactivé en dur, cf.
-- commentaire de la fonction), alors que le découpage produit cible un
-- accès réel mais plafonné (2 objectifs Free, illimité Essentiel/Pro/
-- Business) — même modèle que `savings_epargne_limit` /
-- `enforce_savings_account_limit()` (20260806120000_plan_catalog.sql),
-- repris ici à l'identique pour rester la seule source de vérité
-- exécutable des limites (IC-010).
--
-- Rollback :
--   drop trigger if exists trg_enforce_goals_limit on public.goals;
--   drop function if exists public.enforce_goals_limit();
--   alter table public.plan_catalog drop column goals_limit;

alter table public.plan_catalog add column goals_limit integer; -- null = illimité

update public.plan_catalog set goals_limit = 2 where plan = 'free';
-- essentiel/pro/business restent NULL (illimité), valeur par défaut de la colonne.

create or replace function public.enforce_goals_limit()
returns trigger
language plpgsql
as $$
declare
  v_plan text;
  v_limit integer;
  v_count integer;
begin
  v_plan := public.effective_plan();
  select goals_limit into v_limit from public.plan_catalog where plan = v_plan;

  if v_limit is not null then
    select count(*) into v_count
    from public.goals
    where user_id = new.user_id and deleted_at is null;

    if v_count >= v_limit then
      raise exception 'Limite de % objectif(s) atteinte pour votre formule.', v_limit;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_goals_limit on public.goals;
create trigger trg_enforce_goals_limit
  before insert on public.goals
  for each row execute function public.enforce_goals_limit();
