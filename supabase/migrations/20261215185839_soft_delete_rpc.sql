-- Corrige les suppressions logiques côté client (bouton corbeille sans effet).
--
-- Constat : les policies SELECT de expenses/incomes/goals/savings_accounts
-- masquent les lignes `deleted_at is not null`. Or Postgres vérifie aussi la
-- NOUVELLE ligne d'un UPDATE contre les policies SELECT dès que l'UPDATE lit
-- la table (clause WHERE id = ...) : `update ... set deleted_at = now()`
-- échoue donc en 42501 ("new row violates row-level security policy"). Le
-- client ignorait l'erreur : la corbeille ne faisait rien.
--
-- Correction : une RPC SECURITY DEFINER unique, limitée à une liste blanche
-- de tables et aux lignes de l'appelant (auth.uid()), qui pose deleted_at.
-- Les policies existantes restent inchangées.
--
-- Rollback :
--   drop function if exists public.soft_delete(text, uuid);

create or replace function public.soft_delete(p_table text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Non authentifié.' using errcode = '42501';
  end if;

  if p_table not in ('expenses', 'incomes', 'goals', 'savings_accounts') then
    raise exception 'Suppression non autorisée pour cette table.' using errcode = '22023';
  end if;

  execute format(
    'update public.%I set deleted_at = now() where id = $1 and user_id = $2 and deleted_at is null',
    p_table
  )
  using p_id, auth.uid();

  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'Élément introuvable ou déjà supprimé.' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.soft_delete(text, uuid) from public, anon;
grant execute on function public.soft_delete(text, uuid) to authenticated, service_role;
