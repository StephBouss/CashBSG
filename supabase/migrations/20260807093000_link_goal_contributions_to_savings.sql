-- IC-002 (CAHIER_CORRECTIONS_POST_AUDIT_IWADU_CASH_CLAUDE_CODE.md) — Relie
-- chaque contribution d'objectif à une épargne réelle.
--
-- Constat : goal_contributions (P0.5, migration 20260806091500) trace bien
-- une progression, mais contribute_to_goal() ne crée aucun savings_movement
-- — un objectif peut donc afficher 500 000 FCFA de progression sans qu'un
-- seul franc n'ait jamais été déposé sur un compte d'épargne réel.
--
-- Correction :
-- 1) goal_contributions gagne savings_account_id / savings_movement_id
--    (nullable — une contribution réelle les remplit, un solde déclaré non
--    rapproché reste NULL) et is_opening_balance.
-- 2) Toutes les lignes existantes sont marquées is_opening_balance = true :
--    aucune n'a jamais eu de mouvement réel associé (contribute_to_goal ne
--    savait pas en créer avant cette migration) — on ne fabrique pas
--    rétroactivement un mouvement inventé, conformément à la consigne "ne
--    jamais fabriquer silencieusement de faux argent".
-- 3) Plus aucun INSERT direct client sur goal_contributions : la policy
--    d'insert est retirée, contribute_to_goal()/withdraw_from_goal()/
--    declare_goal_opening_balance() deviennent SECURITY DEFINER et sont les
--    seuls chemins d'écriture.
-- 4) contribute_to_goal() exige désormais un compte d'épargne actif
--    appartenant à l'appelant, crée le savings_movement puis la
--    contribution liée dans la même transaction (atomique par construction :
--    une seule fonction, un rollback automatique si une étape échoue).
-- 5) withdraw_from_goal() : RPC symétrique pour un retrait/correction —
--    mouvement et contribution négatifs liés, sans jamais réécrire une
--    ligne historique.
-- 6) reconcile_goal_opening_balance() : permet de rattacher a posteriori un
--    solde déclaré (is_opening_balance sans mouvement) à un compte réel, en
--    créant le mouvement manquant pour le même montant que la ligne
--    d'origine — sans jamais modifier ce montant historique.
-- 7) Idempotence : idempotency_key + index unique partiel (goal_id, clé) —
--    une double soumission réseau avec la même clé ne crée qu'une
--    contribution.
--
-- Rollback :
--   drop function if exists public.reconcile_goal_opening_balance(uuid, uuid);
--   drop function if exists public.declare_goal_opening_balance(uuid, numeric, text);
--   drop function if exists public.withdraw_from_goal(uuid, uuid, numeric, text);
--   drop function if exists public.contribute_to_goal(uuid, uuid, numeric, text, text); -- nouvelle signature
--   create policy "goal_contributions_insert_own" on public.goal_contributions for insert with check (auth.uid() = user_id and exists (select 1 from public.goals g where g.id = goal_id and g.user_id = auth.uid()));
--   -- puis recréer contribute_to_goal(uuid, numeric, text) dans sa version 20260806091500
--   alter table public.goal_contributions drop column savings_account_id, drop column savings_movement_id, drop column is_opening_balance, drop column idempotency_key;

alter table public.goal_contributions
  add column savings_account_id uuid references public.savings_accounts(id),
  add column savings_movement_id uuid unique references public.savings_movements(id),
  add column is_opening_balance boolean not null default false,
  add column idempotency_key text;

create unique index idx_goal_contributions_idempotency
  on public.goal_contributions (goal_id, idempotency_key)
  where idempotency_key is not null;

-- Reprise : aucune ligne existante n'a de mouvement réel, donc aucune ne
-- représente une épargne effectivement rapprochée d'un compte.
update public.goal_contributions set is_opening_balance = true where savings_movement_id is null;

drop policy if exists "goal_contributions_insert_own" on public.goal_contributions;

drop function if exists public.contribute_to_goal(uuid, numeric, text);

-- Contribution réelle : exige un compte d'épargne actif de l'appelant,
-- crée le dépôt puis la contribution liée, dans la même transaction.
create or replace function public.contribute_to_goal(
  p_goal_id uuid,
  p_savings_account_id uuid,
  p_amount numeric,
  p_note text default null,
  p_idempotency_key text default null
)
returns table (goal_id uuid, montant_epargne numeric, contribution_id uuid, savings_movement_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contribution_id uuid;
  v_movement_id uuid;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Le montant de la contribution doit être strictement positif.';
  end if;

  if not exists (select 1 from public.goals where id = p_goal_id and user_id = auth.uid()) then
    raise exception 'Objectif introuvable ou accès refusé.';
  end if;

  if not exists (
    select 1 from public.savings_accounts
    where id = p_savings_account_id and user_id = auth.uid()
      and type = 'epargne' and deleted_at is null
  ) then
    raise exception 'Compte d''épargne introuvable, inactif ou accès refusé.';
  end if;

  -- Idempotence : une résoumission avec la même clé renvoie la contribution
  -- déjà créée au lieu d'en créer une seconde.
  if p_idempotency_key is not null then
    select c.id, c.savings_movement_id into v_contribution_id, v_movement_id
    from public.goal_contributions c
    where c.goal_id = p_goal_id and c.idempotency_key = p_idempotency_key;

    if found then
      return query
        select g.id, g.montant_epargne, v_contribution_id, v_movement_id
        from public.goals g where g.id = p_goal_id;
      return;
    end if;
  end if;

  insert into public.savings_movements (user_id, account_id, montant, date)
  values (auth.uid(), p_savings_account_id, p_amount, current_date)
  returning id into v_movement_id;

  insert into public.goal_contributions
    (user_id, goal_id, montant, note, savings_account_id, savings_movement_id, idempotency_key)
  values
    (auth.uid(), p_goal_id, p_amount, p_note, p_savings_account_id, v_movement_id, p_idempotency_key)
  returning id into v_contribution_id;

  return query
    select g.id, g.montant_epargne, v_contribution_id, v_movement_id
    from public.goals g where g.id = p_goal_id;
end;
$$;

grant execute on function public.contribute_to_goal(uuid, uuid, numeric, text, text) to authenticated;
revoke execute on function public.contribute_to_goal(uuid, uuid, numeric, text, text) from public, anon;

-- Retrait/correction : mouvement et contribution négatifs liés, jamais de
-- réécriture d'une ligne historique existante.
create or replace function public.withdraw_from_goal(
  p_goal_id uuid,
  p_savings_account_id uuid,
  p_amount numeric,
  p_note text default null
)
returns table (goal_id uuid, montant_epargne numeric, contribution_id uuid, savings_movement_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contribution_id uuid;
  v_movement_id uuid;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Le montant du retrait doit être strictement positif.';
  end if;

  if not exists (select 1 from public.goals where id = p_goal_id and user_id = auth.uid()) then
    raise exception 'Objectif introuvable ou accès refusé.';
  end if;

  if not exists (
    select 1 from public.savings_accounts
    where id = p_savings_account_id and user_id = auth.uid()
      and type = 'epargne' and deleted_at is null
  ) then
    raise exception 'Compte d''épargne introuvable, inactif ou accès refusé.';
  end if;

  insert into public.savings_movements (user_id, account_id, montant, date)
  values (auth.uid(), p_savings_account_id, -p_amount, current_date)
  returning id into v_movement_id;

  insert into public.goal_contributions
    (user_id, goal_id, montant, note, savings_account_id, savings_movement_id)
  values
    (auth.uid(), p_goal_id, -p_amount, p_note, p_savings_account_id, v_movement_id)
  returning id into v_contribution_id;

  return query
    select g.id, g.montant_epargne, v_contribution_id, v_movement_id
    from public.goals g where g.id = p_goal_id;
end;
$$;

grant execute on function public.withdraw_from_goal(uuid, uuid, numeric, text) to authenticated;
revoke execute on function public.withdraw_from_goal(uuid, uuid, numeric, text) from public, anon;

-- Solde déclaré à la création d'un objectif ("déjà épargné") : pas encore
-- rattaché à un compte réel — is_opening_balance = true dès l'origine,
-- affiché comme "à rapprocher" jusqu'à reconciliation explicite.
create or replace function public.declare_goal_opening_balance(
  p_goal_id uuid,
  p_amount numeric,
  p_note text default null
)
returns table (goal_id uuid, montant_epargne numeric, contribution_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contribution_id uuid;
begin
  if p_amount is null or p_amount = 0 then
    raise exception 'Le solde déclaré doit être différent de zéro.';
  end if;

  if not exists (select 1 from public.goals where id = p_goal_id and user_id = auth.uid()) then
    raise exception 'Objectif introuvable ou accès refusé.';
  end if;

  insert into public.goal_contributions (user_id, goal_id, montant, note, is_opening_balance)
  values (auth.uid(), p_goal_id, p_amount, coalesce(p_note, 'Solde de départ déclaré'), true)
  returning id into v_contribution_id;

  return query
    select g.id, g.montant_epargne, v_contribution_id
    from public.goals g where g.id = p_goal_id;
end;
$$;

grant execute on function public.declare_goal_opening_balance(uuid, numeric, text) to authenticated;
revoke execute on function public.declare_goal_opening_balance(uuid, numeric, text) from public, anon;

-- Rattache a posteriori un solde déclaré non rapproché à un compte réel, en
-- créant le mouvement manquant pour le MÊME montant que la ligne d'origine
-- (jamais de modification du montant historique).
create or replace function public.reconcile_goal_opening_balance(
  p_contribution_id uuid,
  p_savings_account_id uuid
)
returns table (contribution_id uuid, savings_movement_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_montant numeric;
  v_created_at timestamptz;
  v_movement_id uuid;
begin
  select montant, created_at into v_montant, v_created_at
  from public.goal_contributions
  where id = p_contribution_id
    and user_id = auth.uid()
    and is_opening_balance = true
    and savings_movement_id is null;

  if not found then
    raise exception 'Contribution introuvable, déjà rapprochée, ou accès refusé.';
  end if;

  if not exists (
    select 1 from public.savings_accounts
    where id = p_savings_account_id and user_id = auth.uid()
      and type = 'epargne' and deleted_at is null
  ) then
    raise exception 'Compte d''épargne introuvable, inactif ou accès refusé.';
  end if;

  insert into public.savings_movements (user_id, account_id, montant, date)
  values (auth.uid(), p_savings_account_id, v_montant, v_created_at::date)
  returning id into v_movement_id;

  update public.goal_contributions
  set savings_account_id = p_savings_account_id, savings_movement_id = v_movement_id
  where id = p_contribution_id;

  return query select p_contribution_id, v_movement_id;
end;
$$;

grant execute on function public.reconcile_goal_opening_balance(uuid, uuid) to authenticated;
revoke execute on function public.reconcile_goal_opening_balance(uuid, uuid) from public, anon;
