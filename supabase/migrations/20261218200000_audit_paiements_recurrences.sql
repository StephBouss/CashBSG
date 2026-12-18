-- Points ouverts de l'audit du 18 décembre 2026 (soir).
--
-- 1) Conservation des paiements : supprimer un compte effaçait ses paiements
--    (payments.user_id ... on delete cascade). Les deux paiements réels du
--    18 décembre ont disparu ainsi. Les paiements sont des pièces comptables :
--    user_id passe en « on delete set null ». La ligne reste (montant, formule,
--    dates, transaction SasPay) mais n'est plus rattachée à une personne.
--    À la suppression du compte, un trigger :
--      - annule un paiement encore en attente (plus personne à activer) ;
--      - ramène plan_expires_at à la date de suppression : l'abonnement s'arrête
--        là, il ne compte plus dans le MRR des mois suivants.
--
-- 2) Sessions de paiement sans limite : au plus 5 paiements non aboutis créés
--    par compte sur une heure glissante (le webhook ne relit que les 25 plus
--    récents). Message P0001 : relayé tel quel par saspay-checkout.
--
-- 3) Récurrences sans limite : un modèle quotidien daté de 1990 générait des
--    milliers d'occurrences passées. Désormais :
--      - date de début au plus 1 an en arrière (à la création) ;
--      - 50 modèles actifs au plus par compte.
--    Les modèles existants ne sont pas touchés.
--
-- Rollback :
--   drop trigger if exists trg_recurring_transactions_limits on public.recurring_transactions;
--   drop function if exists public.recurring_transactions_limits();
--   drop trigger if exists trg_payments_session_limit on public.payments;
--   drop function if exists public.payments_session_limit();
--   drop trigger if exists trg_payments_account_deleted on public.payments;
--   drop function if exists public.payments_account_deleted();
--   alter table public.payments drop constraint payments_user_id_fkey;
--   -- (échoue s'il existe des paiements orphelins : les garder ailleurs avant)
--   alter table public.payments alter column user_id set not null;
--   alter table public.payments add constraint payments_user_id_fkey
--     foreign key (user_id) references auth.users(id) on delete cascade;

-- ---------------------------------------------------------------------------
-- 1) Paiements conservés après suppression du compte
-- ---------------------------------------------------------------------------

do $$
declare
  v_name text;
begin
  for v_name in
    select c.conname
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.conrelid = 'public.payments'::regclass
      and c.contype = 'f'
      and c.confrelid = 'auth.users'::regclass
      and a.attname = 'user_id'
  loop
    execute format('alter table public.payments drop constraint %I', v_name);
  end loop;
end;
$$;

alter table public.payments alter column user_id drop not null;
alter table public.payments
  add constraint payments_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null;

-- Déclenché par le « set null » de la clé étrangère (une mise à jour de la ligne).
create or replace function public.payments_account_deleted()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.user_id is not null and new.user_id is null then
    if new.status = 'pending' then
      new.status := 'cancelled';
    end if;
    if new.plan_expires_at is not null and new.plan_expires_at > now() then
      new.plan_expires_at := now();
    end if;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_payments_account_deleted on public.payments;
create trigger trg_payments_account_deleted
before update of user_id on public.payments
for each row execute function public.payments_account_deleted();

-- ---------------------------------------------------------------------------
-- 2) Au plus 5 paiements non aboutis par compte et par heure
-- ---------------------------------------------------------------------------

create or replace function public.payments_session_limit()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_recent integer;
begin
  if new.user_id is null then
    return new;
  end if;
  -- Sérialise les créations d'un même compte : deux onglets ne passent pas
  -- la limite ensemble.
  perform pg_advisory_xact_lock(hashtextextended('payments_session_limit:' || new.user_id::text, 0));

  select count(*) into v_recent
  from public.payments
  where user_id = new.user_id
    and status <> 'paid'
    and created_at > now() - interval '1 hour';

  if v_recent >= 5 then
    raise exception 'Trop de tentatives de paiement en une heure. Réessayez un peu plus tard.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_payments_session_limit on public.payments;
create trigger trg_payments_session_limit
before insert on public.payments
for each row execute function public.payments_session_limit();

-- ---------------------------------------------------------------------------
-- 3) Limites des opérations récurrentes
-- ---------------------------------------------------------------------------

create or replace function public.recurring_transactions_limits()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_active integer;
begin
  if tg_op = 'INSERT' and new.date_debut < (current_date - interval '1 year')::date then
    raise exception 'Une opération récurrente ne peut pas commencer plus d''un an en arrière.'
      using errcode = 'P0001';
  end if;

  if new.actif and (tg_op = 'INSERT' or not old.actif) then
    perform pg_advisory_xact_lock(hashtextextended('recurring_limit:' || new.user_id::text, 0));
    select count(*) into v_active
    from public.recurring_transactions
    where user_id = new.user_id and actif and id <> new.id;
    if v_active >= 50 then
      raise exception 'Vous avez atteint la limite de 50 opérations récurrentes actives. Arrêtez-en une avant d''en créer une autre.'
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_recurring_transactions_limits on public.recurring_transactions;
create trigger trg_recurring_transactions_limits
before insert or update of actif on public.recurring_transactions
for each row execute function public.recurring_transactions_limits();

-- Fonctions de déclencheur : jamais appelables directement (cf. durcissement).
revoke all on function public.payments_account_deleted() from public, anon, authenticated;
revoke all on function public.payments_session_limit() from public, anon, authenticated;
revoke all on function public.recurring_transactions_limits() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) Testeurs déjà en formule payante : accès prolongé jusqu'à la fin du test
-- ---------------------------------------------------------------------------
-- 20261218090000 n'a mis en Pro jusqu'au 18/01/2027 que les comptes Start et
-- gratuits : un compte déjà en Pro jusqu'au 15/01 perdait son accès 3 jours
-- avant la fin du test. Pendant la phase de test, tout accès qui s'arrête
-- avant la fin du test est prolongé jusqu'à cette date, en Pro (Pro offert à
-- tous). Un accès qui court au-delà n'est pas touché.
do $$
begin
  if public.beta_test_active() then
    perform set_config('app.bypass_privilege_guard', 'on', true);
    update public.profiles
    set plan = 'pro', plan_expires_at = public.beta_test_ends_at()
    where not is_admin
      and plan <> 'free'
      and plan_expires_at > now()
      and plan_expires_at < public.beta_test_ends_at();
    perform set_config('app.bypass_privilege_guard', 'off', true);
  end if;
end;
$$;
