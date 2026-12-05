-- Audit du 5 décembre 2026 — points mineurs.
--
-- 1) Conseiller IA : une question n'est plus décomptée quand l'appel au
--    fournisseur échoue. refund_ai_quota() rend une unité du mois courant ;
--    elle n'est exécutable QUE par service_role (appelée par la fonction Edge
--    ai-advisor), jamais par un client, sinon le quota redeviendrait
--    contournable (cf. P0.7).
--
-- 2) Fonctions internes appelables par l'API : les helpers lus par les
--    policies RLS restent exécutables par `authenticated`, mais plus par
--    `anon` (droit PUBLIC par défaut de Postgres).
--
-- 3) Table expense_tracker : gelée depuis la fusion dans expenses
--    (20260804190732), vide en production, plus aucun usage dans le code.
--
-- Rollback :
--   drop function if exists public.refund_ai_quota(uuid);
--   grant execute on function public.has_paid_plan() to public;
--   grant execute on function public.is_current_user_admin() to public;
--   grant execute on function public.effective_plan() to public;
--   grant execute on function public.effective_ai_quota() to public;
--   grant execute on function public.history_window_start() to public;
--   (expense_tracker : la recréer depuis 0001_init.sql si nécessaire)

-- 1) ------------------------------------------------------------------------
create or replace function public.refund_ai_quota(p_user_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.ai_quota_usage
  set message_count = greatest(message_count - 1, 0), updated_at = now()
  where user_id = p_user_id
    and period_start = date_trunc('month', now())::date;
$$;

revoke execute on function public.refund_ai_quota(uuid) from public, anon, authenticated;
grant execute on function public.refund_ai_quota(uuid) to service_role;

-- 2) ------------------------------------------------------------------------
revoke execute on function public.has_paid_plan() from public, anon;
grant execute on function public.has_paid_plan() to authenticated, service_role;

revoke execute on function public.is_current_user_admin() from public, anon;
grant execute on function public.is_current_user_admin() to authenticated, service_role;

revoke execute on function public.effective_plan() from public, anon;
grant execute on function public.effective_plan() to authenticated, service_role;

revoke execute on function public.effective_ai_quota() from public, anon;
grant execute on function public.effective_ai_quota() to authenticated, service_role;

revoke execute on function public.history_window_start() from public, anon;
grant execute on function public.history_window_start() to authenticated, service_role;

-- 3) ------------------------------------------------------------------------
-- Garde-fou : ne supprime la table que si elle est réellement vide.
do $$
begin
  if to_regclass('public.expense_tracker') is not null then
    if exists (select 1 from public.expense_tracker) then
      raise notice 'expense_tracker non vide : suppression annulée, à traiter manuellement.';
    else
      drop table public.expense_tracker;
    end if;
  end if;
end;
$$;
