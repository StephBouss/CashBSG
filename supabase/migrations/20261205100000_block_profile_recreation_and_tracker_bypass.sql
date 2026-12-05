-- Audit du 5 décembre 2026 — deux failles de contournement.
--
-- 1) Auto-promotion administrateur (BLOQUANT)
--    La policy "profiles_owner" (0001_init.sql) est `for all` : un inscrit
--    peut DELETE puis INSERT sa propre ligne de profil. Le garde-fou
--    protect_profile_privileges() ne s'exécute qu'en BEFORE UPDATE, donc un
--    INSERT avec is_admin = true / plan = 'pro' / plan_expires_at = 2099
--    passe sans contrôle, et ouvre l'Administration (données de tous).
--    Correctif :
--      - la policy est scindée : le client ne garde que SELECT et UPDATE
--        (seuls usages réels, cf. src/hooks/useProfile.ts) ;
--      - les droits INSERT / DELETE sur profiles sont retirés à anon et
--        authenticated (le profil est créé par handle_new_user(), security
--        definer, et supprimé en cascade depuis auth.users) ;
--      - défense en profondeur : un BEFORE INSERT force les valeurs par
--        défaut de is_admin / plan / plan_expires_at pour toute requête
--        venant d'un client (anon/authenticated).
--
-- 2) Plafond Tracker contournable (IMPORTANT)
--    enforce_tracker_limit() compte les lignes créées depuis le 1er du mois
--    via created_at, que le client peut fournir librement à l'INSERT
--    (antidatage), et ne s'exécute qu'à l'INSERT : une dépense créée avec
--    source = 'facture' puis passée en 'tracker' par UPDATE échappe au
--    compte. Correctif : created_at est imposé par le serveur à l'INSERT, et
--    created_at / source sont figés à l'UPDATE pour les requêtes client.
--
-- Rollback :
--   drop trigger if exists trg_freeze_expense_origin on public.expenses;
--   drop trigger if exists a_trg_force_expense_created_at on public.expenses;
--   drop function if exists public.freeze_expense_origin();
--   drop function if exists public.force_expense_created_at();
--   drop trigger if exists trg_protect_profile_insert on public.profiles;
--   drop function if exists public.protect_profile_insert();
--   grant insert, delete on public.profiles to authenticated;
--   drop policy if exists "profiles_select_own" on public.profiles;
--   drop policy if exists "profiles_update_own" on public.profiles;
--   create policy "profiles_owner" on public.profiles
--     for all using (auth.uid() = id) with check (auth.uid() = id);

-- ---------------------------------------------------------------------------
-- 1) profiles : plus de DELETE / INSERT côté client
-- ---------------------------------------------------------------------------

drop policy if exists "profiles_owner" on public.profiles;

create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

revoke insert, delete on public.profiles from anon, authenticated;

create or replace function public.protect_profile_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- auth.role() vaut 'anon' / 'authenticated' pour une requête PostgREST ;
  -- il est vide pour handle_new_user() (inscription via GoTrue) et vaut
  -- 'service_role' pour les fonctions Edge d'administration.
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    new.is_admin        := false;
    new.plan            := 'free';
    new.plan_expires_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_insert on public.profiles;
create trigger trg_protect_profile_insert
before insert on public.profiles
for each row execute function public.protect_profile_insert();

-- ---------------------------------------------------------------------------
-- 2) expenses : created_at imposé, source et created_at figés
-- ---------------------------------------------------------------------------

create or replace function public.force_expense_created_at()
returns trigger
language plpgsql
as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    new.created_at := now();
  end if;
  return new;
end;
$$;

-- Le nom commence par "a_" pour s'exécuter avant trg_enforce_tracker_limit
-- (les triggers BEFORE d'une même table s'exécutent par ordre alphabétique),
-- qui doit voir la date imposée.
drop trigger if exists a_trg_force_expense_created_at on public.expenses;
create trigger a_trg_force_expense_created_at
before insert on public.expenses
for each row execute function public.force_expense_created_at();

create or replace function public.freeze_expense_origin()
returns trigger
language plpgsql
as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    new.source     := old.source;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_freeze_expense_origin on public.expenses;
create trigger trg_freeze_expense_origin
before update on public.expenses
for each row execute function public.freeze_expense_origin();
