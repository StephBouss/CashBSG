-- Corrige un bug introduit par 20260807090000/20260807100000 : `date_paiement`
-- est `timestamptz` (0001_init.sql), pas `date`. Comparer directement une
-- valeur timestamptz à une borne `date` (`date_paiement >= p_start`) caste
-- implicitement p_start à minuit dans le fuseau de session, mais
-- `date_paiement <= p_end` exclurait alors un paiement enregistré après
-- minuit le dernier jour de la période (ex: date_paiement = 31/08 14h00 vs
-- p_end = 31/08 00h00 → 14h00 > 00h00 → exclu à tort). Détecté par le test
-- IC-001 ajouté dans security.integration.test.ts (mark_expense_paid stocke
-- bien '2026-08-05T00:00:00+00:00', mais le filtrage par plage aurait pu
-- perdre des paiements horodatés plus tard dans la journée).
--
-- Correction : caster explicitement `date_paiement::date` avant comparaison
-- aux bornes `date`, partout où c'est utilisé — même principe que
-- date_echeance, qui est déjà de type `date`.
--
-- Rollback : réappliquer 20260807090000/20260807100000 dans leur version
-- d'origine (comparaison directe timestamptz/date).

create or replace function public.financial_summary(
  p_start date,
  p_end date,
  p_reference date default current_date
)
returns table (
  revenus_encaisses numeric,
  depenses_payees numeric,
  charges_a_venir numeric,
  charges_en_retard numeric,
  charges_restantes numeric,
  flux_epargne_net numeric,
  solde_liquide numeric,
  reste_a_vivre_previsionnel numeric,
  epargne_periode numeric,
  epargne_cumulee numeric
)
language sql
stable
security definer
set search_path = public
as $$
  with rev as (
    select coalesce(sum(montant), 0)::numeric as total
    from public.incomes
    where user_id = auth.uid() and deleted_at is null
      and date >= p_start and date <= p_end
  ),
  dep_payees as (
    select coalesce(sum(montant), 0)::numeric as total
    from public.expenses
    where user_id = auth.uid() and deleted_at is null
      and statut = 'paye'
      and date_paiement::date >= p_start and date_paiement::date <= p_end
  ),
  charges_venir as (
    select coalesce(sum(montant), 0)::numeric as total
    from public.expenses
    where user_id = auth.uid() and deleted_at is null
      and statut <> 'paye'
      and date_echeance >= p_reference
      and date_echeance <= p_end
  ),
  charges_retard as (
    select coalesce(sum(montant), 0)::numeric as total
    from public.expenses
    where user_id = auth.uid() and deleted_at is null
      and statut <> 'paye'
      and date_echeance < p_reference
      and date_echeance <= p_end
  ),
  epargne_periode as (
    select coalesce(sum(m.montant), 0)::numeric as total
    from public.savings_movements m
    where m.user_id = auth.uid() and m.deleted_at is null
      and m.date >= p_start and m.date <= p_end
  ),
  epargne_cumulee as (
    select coalesce(sum(m.montant), 0)::numeric as total
    from public.savings_movements m
    where m.user_id = auth.uid() and m.deleted_at is null
      and m.date <= p_end
  )
  select
    rev.total,
    dep_payees.total,
    charges_venir.total,
    charges_retard.total,
    charges_venir.total + charges_retard.total,
    epargne_periode.total,
    rev.total - dep_payees.total - epargne_periode.total,
    (rev.total - dep_payees.total - epargne_periode.total) - (charges_venir.total + charges_retard.total),
    epargne_periode.total,
    epargne_cumulee.total
  from rev, dep_payees, charges_venir, charges_retard, epargne_periode, epargne_cumulee;
$$;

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
        and e.date_paiement::date >= m.month_start and e.date_paiement::date < (m.month_start + interval '1 month')::date
    ), 0)::numeric as total_depenses,
    coalesce((
      select sum(i.montant) from public.incomes i
      where i.user_id = auth.uid() and i.deleted_at is null
        and i.date >= m.month_start and i.date < (m.month_start + interval '1 month')::date
    ), 0)::numeric
    - coalesce((
      select sum(e.montant) from public.expenses e
      where e.user_id = auth.uid() and e.deleted_at is null and e.statut = 'paye'
        and e.date_paiement::date >= m.month_start and e.date_paiement::date < (m.month_start + interval '1 month')::date
    ), 0)::numeric as solde,
    coalesce((
      select sum(sm.montant) from public.savings_movements sm
      where sm.user_id = auth.uid() and sm.deleted_at is null
        and sm.date >= m.month_start and sm.date < (m.month_start + interval '1 month')::date
    ), 0)::numeric as epargne_nette
  from months m
  order by m.month_start;
$$;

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
        and e.date_paiement::date >= p_start and e.date_paiement::date <= p_end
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
