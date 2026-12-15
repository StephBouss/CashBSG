-- Opérations ponctuelles ou récurrentes (dépenses ET revenus).
--
-- Demande : à la création d'une dépense ou d'un revenu, indiquer s'il est
-- ponctuel ou récurrent ; une opération récurrente est reportée
-- automatiquement chaque mois, sans fin ou jusqu'au mois choisi.
--
-- Existant (20260806130000_recurring_incomes.sql + 20260813090000) : seuls
-- les revenus avaient une récurrence, sur le modèle "ligne racine" (la 1re
-- occurrence porte la définition, les suivantes pointent vers elle via
-- incomes.recurrence_source_id). Limites de ce modèle, qui empêchent de
-- l'étendre tel quel aux dépenses :
--   * modifier la récurrence (montant, libellé) réécrit la 1re occurrence,
--     donc l'historique ;
--   * supprimer la 1re occurrence arrête toute la série ;
--   * pas de date de fin ;
--   * la date suivante était calculée à partir de la DERNIÈRE occurrence
--     (dernière date + 1 mois) : une série ancrée le 31 dérivait
--     définitivement au 28 après février.
--
-- Modèle retenu : une table de modèles `recurring_transactions` (type
-- revenu/dépense, libellé, montant, catégorie, fréquence, date de début,
-- date de fin optionnelle, actif). Chaque occurrence est une ligne normale de
-- incomes/expenses qui référence son modèle via `recurring_id`. Ainsi :
--   * toutes les vues/RPC existantes (financial_summary, statuts, rappels,
--     export) voient les occurrences sans aucune modification ;
--   * modifier un modèle ne touche que les occurrences FUTURES ;
--   * supprimer/payer/modifier une occurrence n'affecte pas la série ;
--   * l'occurrence n est toujours calculée depuis la date de début
--     (date_debut + n mois) : Postgres borne au dernier jour du mois court
--     (31 janv. -> 28 févr. -> 31 mars), sans dérive.
--
-- Génération : fonction idempotente generate_recurring_occurrences().
--   * Index unique partiel (recurring_id, date) sur incomes et expenses +
--     `on conflict do nothing` : deux exécutions concurrentes ne peuvent
--     pas créer de doublon. L'index n'exclut pas les lignes supprimées
--     (soft delete) : une occurrence supprimée n'est jamais recréée.
--   * `genere_jusqu_au` mémorise la dernière date générée : une occurrence
--     supprimée définitivement (delete) n'est pas non plus recréée.
--   * Horizon : une dépense récurrente est créée dès le début de son mois
--     (statut "a_venir", échéance au même jour du mois) pour apparaître dans
--     les échéances à venir ; un revenu récurrent n'est créé qu'à sa date
--     (règle P1.6 conservée : pas de revenu compté avant d'être perçu). La
--     1re occurrence, saisie par l'utilisateur, est toujours créée.
-- Déclencheurs : (1) pg_cron quotidien pour tout le monde ; (2) RPC
-- generate_my_recurring_occurrences() appelée par l'application à
-- l'ouverture des pages Dépenses/Revenus (rattrapage immédiat, limité à
-- l'utilisateur connecté) ; (3) création via create_recurring_transaction()
-- qui génère immédiatement les occurrences dues. Ce triple déclenchement
-- est sûr grâce à l'idempotence ci-dessus.
--
-- Reprise de l'existant : chaque revenu "racine" récurrent devient un
-- modèle (même id), ses occurrences sont rattachées via recurring_id.
-- Les colonnes incomes.recurrence_source_id/recurrence_active sont
-- conservées (rollback) mais ne pilotent plus rien.
-- Compatibilité : un revenu inséré directement avec `frequence` (ancien
-- client en cache) crée automatiquement son modèle (trigger).
--
-- Appliquée en prod le 2026-12-15 (via MCP, version 20261215191141).
--
-- Rollback :
--   select cron.unschedule('generate-recurring-transactions-daily');
--   drop trigger if exists trg_income_frequence_to_recurring on public.incomes;
--   drop function if exists public.income_frequence_to_recurring();
--   drop function if exists public.generate_my_recurring_occurrences();
--   drop function if exists public.stop_recurring_transaction(uuid, boolean);
--   drop function if exists public.update_recurring_transaction(uuid, text, numeric, uuid, date, boolean);
--   drop function if exists public.create_recurring_transaction(text, text, numeric, uuid, text, date, date, text);
--   drop function if exists public.generate_recurring_occurrences(uuid);
--   alter table public.incomes drop column recurring_id;
--   alter table public.expenses drop column recurring_id;
--   drop table public.recurring_transactions;
--   -- puis rejouer 20260813090000_add_daily_income_recurrence.sql et
--   -- re-planifier 'generate-recurring-incomes-daily' (0 4 * * *).

-- ---------------------------------------------------------------------------
-- 1) Table des modèles
-- ---------------------------------------------------------------------------

create table public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('revenu', 'depense')),
  nom text not null check (length(btrim(nom)) > 0),
  montant numeric not null check (montant > 0),
  category_id uuid references public.categories(id) on delete set null,
  priorite text,
  frequence text not null default 'mensuel'
    check (frequence in ('quotidien', 'hebdomadaire', 'mensuel', 'annuel')),
  date_debut date not null,
  date_fin date,
  actif boolean not null default true,
  genere_jusqu_au date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recurring_transactions_fin_apres_debut check (date_fin is null or date_fin >= date_debut)
);

create index idx_recurring_transactions_user on public.recurring_transactions (user_id);
create index idx_recurring_transactions_active on public.recurring_transactions (actif) where actif;

create trigger trg_set_updated_at_recurring_transactions
before update on public.recurring_transactions
for each row execute function public.set_updated_at();

alter table public.recurring_transactions enable row level security;

create policy "recurring_transactions_select_own" on public.recurring_transactions
  for select using (auth.uid() = user_id);
create policy "recurring_transactions_update_own" on public.recurring_transactions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "recurring_transactions_delete_own" on public.recurring_transactions
  for delete using (auth.uid() = user_id);
-- Pas d'INSERT/UPDATE direct : création, modification et arrêt passent
-- exclusivement par les RPC create_/update_/stop_recurring_transaction()
-- (propriétaire et catégorie vérifiés, curseur de génération protégé,
-- échéances non payées retirées de façon atomique).
revoke insert, update on public.recurring_transactions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Lien occurrences -> modèle
-- ---------------------------------------------------------------------------

alter table public.incomes
  add column recurring_id uuid references public.recurring_transactions(id) on delete set null;
alter table public.expenses
  add column recurring_id uuid references public.recurring_transactions(id) on delete set null;

create unique index idx_incomes_recurring_occurrence_unique
  on public.incomes (recurring_id, date)
  where recurring_id is not null;
create unique index idx_expenses_recurring_occurrence_unique
  on public.expenses (recurring_id, date_echeance)
  where recurring_id is not null;

-- ---------------------------------------------------------------------------
-- 3) Reprise des revenus récurrents existants (modèle "racine")
-- ---------------------------------------------------------------------------

insert into public.recurring_transactions
  (id, user_id, type, nom, montant, category_id, frequence, date_debut, actif, genere_jusqu_au, created_at)
select
  r.id,
  r.user_id,
  'revenu',
  coalesce(nullif(btrim(r.nom), ''), 'Revenu récurrent'),
  greatest(r.montant, 0.01),
  r.category_id,
  r.frequence,
  r.date,
  r.recurrence_active and r.deleted_at is null,
  (select max(s.date) from public.incomes s where s.id = r.id or s.recurrence_source_id = r.id),
  r.created_at
from public.incomes r
where r.recurrence_source_id is null
  and r.frequence in ('quotidien', 'hebdomadaire', 'mensuel', 'annuel');

update public.incomes i
set recurring_id = coalesce(i.recurrence_source_id, i.id)
where exists (
  select 1 from public.recurring_transactions t
  where t.id = coalesce(i.recurrence_source_id, i.id)
);

-- L'ancien générateur est remplacé (voir plus bas).
do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'generate-recurring-incomes-daily';
end;
$$;

-- ---------------------------------------------------------------------------
-- 4) Générateur idempotent
-- ---------------------------------------------------------------------------

create or replace function public.generate_recurring_occurrences(p_user_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tpl record;
  v_step interval;
  v_horizon date;
  v_last date;
  v_n integer;
  v_date date;
  v_created integer := 0;
  v_rows integer;
  v_guard integer;
begin
  for v_tpl in
    select * from public.recurring_transactions
    where actif
      and (p_user_id is null or user_id = p_user_id)
    order by id
    for update skip locked
  loop
    v_step := case v_tpl.frequence
      when 'quotidien' then interval '1 day'
      when 'hebdomadaire' then interval '7 days'
      when 'mensuel' then interval '1 month'
      when 'annuel' then interval '1 year'
    end;

    -- Dépense : tout le mois courant (échéances "à venir").
    -- Revenu : jusqu'à aujourd'hui seulement (pas de revenu avant sa date).
    -- La 1re occurrence (saisie par l'utilisateur) est toujours due.
    if v_tpl.type = 'depense' then
      v_horizon := (date_trunc('month', current_date) + interval '1 month - 1 day')::date;
    else
      v_horizon := current_date;
    end if;
    v_horizon := greatest(v_horizon, v_tpl.date_debut);
    if v_tpl.date_fin is not null then
      v_horizon := least(v_horizon, v_tpl.date_fin);
    end if;

    v_last := v_tpl.genere_jusqu_au;

    -- Saute directement aux occurrences postérieures au curseur (une série
    -- quotidienne ancienne ne doit pas reboucler depuis le début).
    if v_last is null or v_last < v_tpl.date_debut then
      v_n := 0;
    else
      v_n := case v_tpl.frequence
        when 'quotidien' then v_last - v_tpl.date_debut
        when 'hebdomadaire' then (v_last - v_tpl.date_debut) / 7
        when 'mensuel' then
          (extract(year from v_last)::int - extract(year from v_tpl.date_debut)::int) * 12
          + extract(month from v_last)::int - extract(month from v_tpl.date_debut)::int
        when 'annuel' then extract(year from v_last)::int - extract(year from v_tpl.date_debut)::int
      end;
      v_n := greatest(v_n, 0);
    end if;

    v_guard := 0;
    loop
      -- Toujours depuis la date de début : 31 janv. + 1 mois = 28 févr.,
      -- + 2 mois = 31 mars (pas de dérive au 28).
      v_date := (v_tpl.date_debut + v_n * v_step)::date;
      exit when v_date > v_horizon or v_guard >= 1000;

      if v_last is null
        or (v_date > v_last
            and (v_tpl.frequence not in ('mensuel', 'annuel')
                 or date_trunc('month', v_date) > date_trunc('month', v_last)))
      then
        if v_tpl.type = 'depense' then
          insert into public.expenses
            (user_id, category_id, nom, montant, date_echeance, priorite, statut, source, recurring_id)
          values
            (v_tpl.user_id, v_tpl.category_id, v_tpl.nom, v_tpl.montant, v_date, v_tpl.priorite,
             'a_venir', 'facture', v_tpl.id)
          on conflict (recurring_id, date_echeance) where recurring_id is not null do nothing;
        else
          insert into public.incomes
            (user_id, category_id, nom, montant, frequence, date, recurring_id)
          values
            (v_tpl.user_id, v_tpl.category_id, v_tpl.nom, v_tpl.montant, v_tpl.frequence, v_date, v_tpl.id)
          on conflict (recurring_id, date) where recurring_id is not null do nothing;
        end if;

        get diagnostics v_rows = row_count;
        v_created := v_created + v_rows;
        v_last := v_date;
      end if;

      v_n := v_n + 1;
      v_guard := v_guard + 1;
    end loop;

    if v_last is distinct from v_tpl.genere_jusqu_au then
      update public.recurring_transactions set genere_jusqu_au = v_last where id = v_tpl.id;
    end if;
  end loop;

  return v_created;
end;
$$;

revoke execute on function public.generate_recurring_occurrences(uuid) from public, anon, authenticated;
grant execute on function public.generate_recurring_occurrences(uuid) to service_role;

-- Rattrapage à la demande, limité à l'utilisateur connecté.
create or replace function public.generate_my_recurring_occurrences()
returns integer
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.';
  end if;
  return public.generate_recurring_occurrences(auth.uid());
end;
$$;

revoke execute on function public.generate_my_recurring_occurrences() from public, anon;
grant execute on function public.generate_my_recurring_occurrences() to authenticated;

-- Compatibilité : l'ancien point d'entrée (job/tests P1.6) délègue au
-- nouveau générateur.
create or replace function public.generate_recurring_income_occurrences()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.generate_recurring_occurrences(null);
end;
$$;

revoke execute on function public.generate_recurring_income_occurrences() from public, authenticated, anon;
grant execute on function public.generate_recurring_income_occurrences() to service_role;

-- ---------------------------------------------------------------------------
-- 5) Création atomique (modèle + occurrences dues)
-- ---------------------------------------------------------------------------

create or replace function public.create_recurring_transaction(
  p_type text,
  p_nom text,
  p_montant numeric,
  p_category_id uuid,
  p_frequence text,
  p_date_debut date,
  p_date_fin date default null,
  p_priorite text default null
)
returns public.recurring_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_row public.recurring_transactions;
begin
  if v_user is null then
    raise exception 'Authentification requise.';
  end if;

  if p_category_id is not null and not exists (
    select 1 from public.categories
    where id = p_category_id and user_id = v_user and type = p_type
  ) then
    raise exception 'Catégorie introuvable.';
  end if;

  insert into public.recurring_transactions
    (user_id, type, nom, montant, category_id, priorite, frequence, date_debut, date_fin)
  values
    (v_user, p_type, btrim(p_nom), p_montant, p_category_id, p_priorite,
     coalesce(p_frequence, 'mensuel'), p_date_debut, p_date_fin)
  returning * into v_row;

  perform public.generate_recurring_occurrences(v_user);

  select * into v_row from public.recurring_transactions where id = v_row.id;
  return v_row;
end;
$$;

revoke execute on function public.create_recurring_transaction(text, text, numeric, uuid, text, date, date, text) from public, anon;
grant execute on function public.create_recurring_transaction(text, text, numeric, uuid, text, date, date, text) to authenticated;

-- Modification : le modèle (donc les occurrences FUTURES) prend les
-- nouvelles valeurs ; l'historique n'est jamais réécrit. Avec
-- p_apply_to_pending (dépenses), les échéances déjà créées, non payées et pas
-- encore échues sont alignées, et celles au-delà de la nouvelle date de fin
-- sont retirées (soft delete).
create or replace function public.update_recurring_transaction(
  p_id uuid,
  p_nom text,
  p_montant numeric,
  p_category_id uuid,
  p_date_fin date,
  p_apply_to_pending boolean default false
)
returns public.recurring_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.recurring_transactions;
begin
  select * into v_row from public.recurring_transactions
  where id = p_id and user_id = auth.uid()
  for update;
  if not found then
    raise exception 'Récurrence introuvable ou accès refusé.';
  end if;

  if p_category_id is not null and not exists (
    select 1 from public.categories
    where id = p_category_id and user_id = v_row.user_id and type = v_row.type
  ) then
    raise exception 'Catégorie introuvable.';
  end if;

  update public.recurring_transactions
  set nom = btrim(p_nom), montant = p_montant, category_id = p_category_id, date_fin = p_date_fin
  where id = p_id
  returning * into v_row;

  if p_apply_to_pending and v_row.type = 'depense' then
    update public.expenses
    set nom = v_row.nom, montant = v_row.montant, category_id = v_row.category_id
    where recurring_id = p_id and statut <> 'paye' and deleted_at is null
      and date_echeance >= current_date;

    if p_date_fin is not null then
      update public.expenses
      set deleted_at = now()
      where recurring_id = p_id and statut <> 'paye' and deleted_at is null
        and date_echeance > p_date_fin;
    end if;
  end if;

  -- Une date de fin repoussée peut rendre des occurrences dues.
  perform public.generate_recurring_occurrences(v_row.user_id);

  select * into v_row from public.recurring_transactions where id = p_id;
  return v_row;
end;
$$;

revoke execute on function public.update_recurring_transaction(uuid, text, numeric, uuid, date, boolean) from public, anon;
grant execute on function public.update_recurring_transaction(uuid, text, numeric, uuid, date, boolean) to authenticated;

-- Arrêt : plus aucune occurrence générée. Avec p_remove_pending (dépenses),
-- les échéances non payées postérieures à aujourd'hui sont retirées.
create or replace function public.stop_recurring_transaction(p_id uuid, p_remove_pending boolean default false)
returns public.recurring_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.recurring_transactions;
begin
  update public.recurring_transactions
  set actif = false
  where id = p_id and user_id = auth.uid()
  returning * into v_row;
  if not found then
    raise exception 'Récurrence introuvable ou accès refusé.';
  end if;

  if p_remove_pending and v_row.type = 'depense' then
    update public.expenses
    set deleted_at = now()
    where recurring_id = p_id and statut <> 'paye' and deleted_at is null
      and date_echeance > current_date;
  end if;

  return v_row;
end;
$$;

revoke execute on function public.stop_recurring_transaction(uuid, boolean) from public, anon;
grant execute on function public.stop_recurring_transaction(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Compatibilité : revenu inséré avec `frequence` => modèle automatique
-- ---------------------------------------------------------------------------

create or replace function public.income_frequence_to_recurring()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if new.recurring_id is null
    and new.recurrence_source_id is null
    and new.frequence in ('quotidien', 'hebdomadaire', 'mensuel', 'annuel')
    and new.montant > 0
  then
    insert into public.recurring_transactions
      (user_id, type, nom, montant, category_id, frequence, date_debut, genere_jusqu_au)
    values
      (new.user_id, 'revenu', coalesce(nullif(btrim(new.nom), ''), 'Revenu récurrent'), new.montant,
       new.category_id, new.frequence, new.date, new.date)
    returning id into v_id;
    new.recurring_id := v_id;
  end if;
  return new;
end;
$$;

create trigger trg_income_frequence_to_recurring
before insert on public.incomes
for each row execute function public.income_frequence_to_recurring();

-- ---------------------------------------------------------------------------
-- 7) Planification quotidienne (00:05 UTC : les dépenses du mois
--    apparaissent dès le 1er)
-- ---------------------------------------------------------------------------

select cron.schedule(
  'generate-recurring-transactions-daily',
  '5 0 * * *',
  $$select public.generate_recurring_occurrences(null);$$
);
