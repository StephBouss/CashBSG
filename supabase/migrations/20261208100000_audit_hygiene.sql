-- Audit du 6 décembre 2026 — corrections C2, C3, C4.
--
-- C2 : un utilisateur ne peut créer qu'une demande de formule « en attente »,
--      jamais une demande déjà validée ou traitée (historique faussé).
-- C3 : search_path figé sur les fonctions trigger qui n'en avaient pas, et
--      EXECUTE retiré à public/anon/authenticated sur les fonctions qui ne
--      servent qu'en trigger (un trigger s'exécute sans ce droit).
-- C4 : suppression de la table héritée expense_tracker, après avoir recopié
--      dans expenses les lignes qui n'y seraient pas encore.

-- C2 ------------------------------------------------------------------------
drop policy if exists upgrade_requests_insert_own on public.upgrade_requests;
create policy upgrade_requests_insert_own on public.upgrade_requests
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and status = 'en_attente'
    and processed_by is null
    and processed_at is null
  );

-- C3 ------------------------------------------------------------------------
alter function public.force_expense_created_at() set search_path = public;
alter function public.freeze_expense_origin() set search_path = public;
alter function public.set_updated_at() set search_path = public;
alter function public.enforce_tracker_limit() set search_path = public;
alter function public.enforce_savings_account_limit() set search_path = public;
alter function public.enforce_goals_limit() set search_path = public;

-- Fonctions de trigger uniquement. Les fonctions utilisées par les policies
-- RLS ou appelées par l'application (effective_plan, has_paid_plan,
-- history_window_start, is_current_user_admin, RPC…) ne sont pas touchées.
do $$
declare
  fn text;
begin
  foreach fn in array array[
    'handle_new_user',
    'protect_profile_insert',
    'protect_profile_privileges',
    'protect_expense_payment_fields',
    'protect_goal_epargne',
    'apply_goal_contribution',
    'lock_devise_if_transactions_exist',
    'enforce_client_errors_rate_limit',
    'enforce_commercialisable_plan',
    'ai_usage_guard',
    'force_expense_created_at',
    'freeze_expense_origin',
    'set_updated_at',
    'enforce_tracker_limit',
    'enforce_savings_account_limit',
    'enforce_goals_limit'
  ] loop
    if to_regprocedure(format('public.%I()', fn)) is not null then
      execute format('revoke execute on function public.%I() from public, anon, authenticated', fn);
    end if;
  end loop;
end $$;

-- C4 ------------------------------------------------------------------------
-- Même correspondance que la fusion 20260804190732 : la date de pointage
-- (created_at, UTC) sert d'échéance et de date de paiement.
do $$
declare
  copied integer;
begin
  if to_regclass('public.expense_tracker') is null then
    return;
  end if;

  insert into public.expenses
    (user_id, category_id, nom, montant, date_echeance, priorite, statut, date_paiement, source, created_at)
  select
    t.user_id,
    t.category_id,
    t.nom,
    t.montant,
    (t.created_at at time zone 'utc')::date,
    null,
    'paye',
    (t.created_at at time zone 'utc')::date,
    'tracker',
    t.created_at
  from public.expense_tracker t
  where not exists (
    select 1
    from public.expenses e
    where e.user_id = t.user_id
      and e.source = 'tracker'
      and e.montant = t.montant
      and e.date_echeance = (t.created_at at time zone 'utc')::date
  );
  get diagnostics copied = row_count;
  raise notice 'expense_tracker : % ligne(s) recopiée(s) dans expenses', copied;

  drop table public.expense_tracker;
end $$;
