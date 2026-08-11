-- IC-003 (CAHIER_CORRECTIONS_POST_AUDIT_IWADU_CASH_CLAUDE_CODE.md) — Élimine
-- les calculs financiers concurrents côté client.
--
-- Constat : useMonthlyTrend.ts et useCategoryTotalsRange.ts recalculent en
-- TypeScript des sommes revenus/dépenses/épargne déjà couvertes par
-- financial_summary() côté serveur, avec leur propre logique — et
-- utilisaient encore `date_echeance` pour les dépenses "payées" (même bug
-- que IC-001, corrigé ici pour de bon en le supprimant à la source plutôt
-- qu'en le corrigeant à deux endroits différents).
--
-- Correction : deux RPC canoniques, cohérents avec financial_summary() et
-- appelés par le Dashboard et les Rapports au lieu de dupliquer la formule :
-- - financial_trend(months, reference) : mêmes bases que financial_summary
--   (revenus par `date`, dépenses payées par `date_paiement`, épargne par
--   `date` de mouvement), un point par mois civil.
-- - expense_category_summary(start, end, basis) : `basis = 'cash'` (défaut)
--   = trésorerie réelle (statut payé, date_paiement) ; `basis = 'due'` =
--   budget prévu (toute dépense de la période par date_echeance, quel que
--   soit son statut). Les deux bases ne doivent jamais être mélangées dans
--   un même total affiché (voir libellés UI "Trésorerie réelle"/"Budget
--   prévu" ajoutés côté frontend).
--
-- Sécurité : SECURITY DEFINER + auth.uid() explicite, même raisonnement que
-- financial_summary() (P0.1) — un impayé ancien ou une dépense d'un mois
-- hors fenêtre d'historique Free ne doit jamais fausser silencieusement un
-- agrégat serveur, seule la lecture détaillée ligne à ligne est limitée par
-- plan (RLS *_history_by_plan).
--
-- Rollback :
--   drop function if exists public.financial_trend(integer, date);
--   drop function if exists public.expense_category_summary(date, date, text);

create or replace function public.financial_trend(p_months integer, p_reference date default current_date)
returns table (
  month_start date,
  total_revenus numeric,
  total_depenses numeric,
  solde numeric,
  epargne_nette numeric
)
language sql
stable
security definer
set search_path = public
as $$
  with months as (
    select generate_series(
      date_trunc('month', p_reference::timestamp) - ((p_months - 1) || ' months')::interval,
      date_trunc('month', p_reference::timestamp),
      interval '1 month'
    )::date as month_start
  )
  select
    m.month_start,
    coalesce((
      select sum(i.montant) from public.incomes i
      where i.user_id = auth.uid() and i.deleted_at is null
        and i.date >= m.month_start and i.date < (m.month_start + interval '1 month')::date
    ), 0)::numeric as total_revenus,
    coalesce((
      select sum(e.montant) from public.expenses e
      where e.user_id = auth.uid() and e.deleted_at is null and e.statut = 'paye'
        and e.date_paiement >= m.month_start and e.date_paiement < (m.month_start + interval '1 month')::date
    ), 0)::numeric as total_depenses,
    coalesce((
      select sum(i.montant) from public.incomes i
      where i.user_id = auth.uid() and i.deleted_at is null
        and i.date >= m.month_start and i.date < (m.month_start + interval '1 month')::date
    ), 0)::numeric
    - coalesce((
      select sum(e.montant) from public.expenses e
      where e.user_id = auth.uid() and e.deleted_at is null and e.statut = 'paye'
        and e.date_paiement >= m.month_start and e.date_paiement < (m.month_start + interval '1 month')::date
    ), 0)::numeric as solde,
    coalesce((
      select sum(sm.montant) from public.savings_movements sm
      where sm.user_id = auth.uid() and sm.deleted_at is null
        and sm.date >= m.month_start and sm.date < (m.month_start + interval '1 month')::date
    ), 0)::numeric as epargne_nette
  from months m
  order by m.month_start;
$$;

grant execute on function public.financial_trend(integer, date) to authenticated;
revoke execute on function public.financial_trend(integer, date) from public, anon;

create or replace function public.expense_category_summary(p_start date, p_end date, p_basis text default 'cash')
returns table (category_id uuid, montant numeric)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_basis not in ('cash', 'due') then
    raise exception 'basis invalide : % (attendu ''cash'' ou ''due'')', p_basis;
  end if;

  if p_basis = 'cash' then
    return query
      select e.category_id, sum(e.montant)::numeric
      from public.expenses e
      where e.user_id = auth.uid() and e.deleted_at is null and e.statut = 'paye'
        and e.date_paiement >= p_start and e.date_paiement <= p_end
      group by e.category_id;
  else
    return query
      select e.category_id, sum(e.montant)::numeric
      from public.expenses e
      where e.user_id = auth.uid() and e.deleted_at is null
        and e.date_echeance >= p_start and e.date_echeance <= p_end
      group by e.category_id;
  end if;
end;
$$;

grant execute on function public.expense_category_summary(date, date, text) to authenticated;
revoke execute on function public.expense_category_summary(date, date, text) from public, anon;
