-- IC-001 (CAHIER_CORRECTIONS_POST_AUDIT_IWADU_CASH_CLAUDE_CODE.md) — La
-- trésorerie réelle doit reposer sur `date_paiement`, jamais `date_echeance`.
--
-- Constat : financial_summary() (P0.1, migration 20260806090000) classe les
-- dépenses payées par `date_echeance`, pas par `date_paiement` : une facture
-- échue en juillet et payée en août est donc comptée dans la trésorerie de
-- juillet, alors que l'argent sort réellement en août. `date_paiement`
-- existe déjà en base (0001_init.sql) mais n'était utilisé nulle part.
--
-- Correction :
-- 1) Backfill déterministe des lignes déjà `paye` sans date_paiement :
--    date_echeance si elle existe, sinon la date de création.
-- 2) Contrainte serveur : une dépense `paye` a toujours une date_paiement.
-- 3) mark_expense_paid()/mark_expense_unpaid() : RPC atomiques, propriétaire
--    vérifié, seuls chemins autorisés pour faire transiter `statut`/
--    `date_paiement` sur une ligne existante (trigger de garde, même
--    mécanisme que protect_goal_epargne/protect_profile_privileges).
--    Les INSERT (facture planifiée, pointage Tracker déjà réglé) restent
--    libres : le Tracker crée volontairement ses lignes déjà `paye`.
-- 4) financial_summary() : `dep_payees` filtre désormais sur `date_paiement`.
--
-- Rollback :
--   drop function if exists public.mark_expense_paid(uuid, date);
--   drop function if exists public.mark_expense_unpaid(uuid);
--   drop trigger if exists trg_protect_expense_payment_fields on public.expenses;
--   drop function if exists public.protect_expense_payment_fields();
--   alter table public.expenses drop constraint if exists expenses_paye_requires_date_paiement;
--   -- puis restaurer financial_summary() dans sa version 20260806090000 (date_echeance)

update public.expenses
set date_paiement = coalesce(date_echeance, created_at::date)
where statut = 'paye' and date_paiement is null;

alter table public.expenses
  add constraint expenses_paye_requires_date_paiement
  check (statut <> 'paye' or date_paiement is not null);

create or replace function public.protect_expense_payment_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(current_setting('app.bypass_expense_payment_guard', true), 'off') <> 'on' then
    new.statut := old.statut;
    new.date_paiement := old.date_paiement;
  end if;
  return new;
end;
$$;

create trigger trg_protect_expense_payment_fields
before update on public.expenses
for each row execute function public.protect_expense_payment_fields();

create or replace function public.mark_expense_paid(p_expense_id uuid, p_paid_at date default current_date)
returns public.expenses
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.expenses;
begin
  if not exists (
    select 1 from public.expenses
    where id = p_expense_id and user_id = auth.uid() and deleted_at is null
  ) then
    raise exception 'Dépense introuvable ou accès refusé.';
  end if;

  perform set_config('app.bypass_expense_payment_guard', 'on', true);

  update public.expenses
  set statut = 'paye', date_paiement = p_paid_at
  where id = p_expense_id;

  perform set_config('app.bypass_expense_payment_guard', 'off', true);

  select * into result from public.expenses where id = p_expense_id;
  return result;
end;
$$;

grant execute on function public.mark_expense_paid(uuid, date) to authenticated;
revoke execute on function public.mark_expense_paid(uuid, date) from public, anon;

-- Retour explicite à un statut non payé (correction d'un pointage erroné) :
-- redevient `en_retard` si l'échéance est déjà passée, sinon `a_venir`.
create or replace function public.mark_expense_unpaid(p_expense_id uuid)
returns public.expenses
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.expenses;
  v_echeance date;
begin
  select date_echeance into v_echeance
  from public.expenses
  where id = p_expense_id and user_id = auth.uid() and deleted_at is null;

  if not found then
    raise exception 'Dépense introuvable ou accès refusé.';
  end if;

  perform set_config('app.bypass_expense_payment_guard', 'on', true);

  update public.expenses
  set statut = case when v_echeance < current_date then 'en_retard' else 'a_venir' end,
      date_paiement = null
  where id = p_expense_id;

  perform set_config('app.bypass_expense_payment_guard', 'off', true);

  select * into result from public.expenses where id = p_expense_id;
  return result;
end;
$$;

grant execute on function public.mark_expense_unpaid(uuid) to authenticated;
revoke execute on function public.mark_expense_unpaid(uuid) from public, anon;

-- financial_summary() : `dep_payees` reprend désormais `date_paiement`
-- (trésorerie réelle) au lieu de `date_echeance` (budget prévu). Signature
-- inchangée : simple `create or replace`.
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
      and date_paiement >= p_start and date_paiement <= p_end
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
