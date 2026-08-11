-- IC-004, IC-006, IC-007 (CAHIER_CORRECTIONS_POST_AUDIT_IWADU_CASH_CLAUDE_CODE.md)

-- IC-004 — Maintenir tous les impayés visibles jusqu'à résolution.
--
-- Constat : la policy "expenses_history_by_plan" (C2.4, migration
-- 20260805110645) borne la lecture détaillée à 2 mois civils pour les
-- comptes Free : `financial_summary()` (SECURITY DEFINER) reste exact, mais
-- la page Dépenses lit `expenses` directement via le contexte RLS de
-- l'utilisateur — un impayé Free vieux de plus de 2 mois disparaîtrait donc
-- silencieusement de la liste des retards, malgré `includeBacklog` côté
-- client qui n'a justement aucune borne basse dans sa requête. Même
-- raisonnement que financial_summary (P0.1) et savings_account_balance
-- (C2.5) : "combien je dois encore payer" ne doit jamais être masqué par un
-- paywall d'historique.
--
-- Correction : RPC canonique paginée, SECURITY DEFINER, sans la contrainte
-- de fenêtre d'historique par plan — un impayé reste visible tant qu'il
-- n'est pas payé, annulé ou archivé, quel que soit le plan.
--
-- Rollback :
--   drop function if exists public.list_overdue_expenses(integer, integer);

create or replace function public.list_overdue_expenses(p_limit integer default 100, p_offset integer default 0)
returns table (
  id uuid,
  category_id uuid,
  nom text,
  montant numeric,
  date_echeance date,
  priorite text,
  statut text,
  date_paiement date
)
language sql
stable
security definer
set search_path = public
as $$
  select e.id, e.category_id, e.nom, e.montant, e.date_echeance, e.priorite, e.statut, e.date_paiement
  from public.expenses e
  where e.user_id = auth.uid()
    and e.deleted_at is null
    and e.statut <> 'paye'
    and e.date_echeance < current_date
  order by e.date_echeance asc
  limit greatest(p_limit, 0)
  offset greatest(p_offset, 0);
$$;

grant execute on function public.list_overdue_expenses(integer, integer) to authenticated;
revoke execute on function public.list_overdue_expenses(integer, integer) from public, anon;

-- IC-006 — Plafonner le message et tout l'historique IA.
--
-- Le message utilisateur (≤ 4000) est déjà borné dans l'Edge Function
-- ai-advisor, mais rien ne l'imposait côté base, et la réponse assistant
-- n'avait aucune borne du tout. Nettoyage déterministe des lignes
-- existantes avant contrainte (tronque, ne supprime jamais) : aucune ligne
-- historique ne doit se retrouver à violer la nouvelle règle.
update public.ai_messages set content = left(content, 4000) where role = 'user' and char_length(content) > 4000;
update public.ai_messages set content = left(content, 8000) where role = 'assistant' and char_length(content) > 8000;
update public.ai_messages set content = '(message vide)' where char_length(trim(content)) = 0;

alter table public.ai_messages
  add constraint ai_messages_content_length check (
    (role = 'user' and char_length(content) between 1 and 4000)
    or (role = 'assistant' and char_length(content) between 1 and 8000)
  );

-- IC-007 — Défense en profondeur : au-delà des policies RLS (aucune policy
-- DELETE n'existe déjà sur ces tables depuis C2.4/P1.5, donc RLS refuse déjà
-- tout DELETE), révoquer explicitement le privilège au niveau SQL — une
-- policy ajoutée par erreur plus tard ne suffirait pas à elle seule à
-- rouvrir la suppression physique.
revoke delete on public.incomes from authenticated, anon;
revoke delete on public.expenses from authenticated, anon;
revoke delete on public.savings_movements from authenticated, anon;
revoke delete on public.savings_accounts from authenticated, anon;
revoke delete on public.goals from authenticated, anon;
revoke delete on public.goal_contributions from authenticated, anon;
