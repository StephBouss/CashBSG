-- Un numéro de téléphone (profiles.whatsapp, stocké normalisé +E.164) ne peut
-- appartenir qu'à un seul compte. L'e-mail l'est déjà (auth.users, Supabase).
--
--   1) Doublon existant : « Maguidou Mama » et « Bio FATAOU » partagent le même
--      numéro. Décision du propriétaire : Maguidou le garde, il est retiré du
--      compte de Bio (la popup « Complétez votre profil » lui en redemandera un).
--   2) Déclencheur profiles_phone_unique_guard :
--        - INSERT (inscription, handle_new_user) : numéro déjà pris → enregistré
--          sans numéro plutôt que de faire échouer la création du compte ;
--        - UPDATE (popup, Paramètres, fiche client admin) : erreur claire, avec
--          hint = 'whatsapp' pour l'afficher sous le champ téléphone.
--   3) Index unique partiel : garantie finale, même en cas d'écritures
--      simultanées.
--   4) phone_is_available(p) : vérification avant inscription (anon). Renvoie
--      seulement vrai/faux ; ne dit jamais à quel compte le numéro appartient.
--
-- Retour arrière :
--   drop function if exists public.phone_is_available(text);
--   drop index if exists public.profiles_whatsapp_unique;
--   drop trigger if exists trg_profiles_phone_unique on public.profiles;
--   drop function if exists public.profiles_phone_unique_guard();
--   (le numéro retiré au compte de Bio n'est pas restauré.)

-- ---------------------------------------------------------------------------
-- 1) Doublon existant
-- ---------------------------------------------------------------------------
update public.profiles p
set whatsapp = null, updated_at = now()
where p.id = '9814a1c5-bda0-4787-8be3-dff06828e491'
  and p.whatsapp is not null
  and exists (
    select 1 from public.profiles o
    where o.id = 'eeddbe11-babc-4a23-9537-4e45e1b1a30a' and o.whatsapp = p.whatsapp
  );

-- Échoue franchement s'il reste un doublon (l'index ci-dessous ne pourrait pas
-- être créé) : on préfère un message explicite.
do $$
declare
  v_dups int;
begin
  select count(*) into v_dups from (
    select whatsapp from public.profiles where whatsapp is not null group by whatsapp having count(*) > 1
  ) d;
  if v_dups > 0 then
    raise exception 'Il reste % numéro(s) de téléphone partagé(s) par plusieurs comptes : à corriger avant cette migration.', v_dups;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2) Déclencheur
-- ---------------------------------------------------------------------------
create or replace function public.profiles_phone_unique_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.whatsapp is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.whatsapp is not distinct from old.whatsapp then
    return new;
  end if;
  -- Sérialise les écritures concurrentes sur un même numéro.
  perform pg_advisory_xact_lock(hashtextextended('profiles_whatsapp:' || new.whatsapp, 0));
  if exists (select 1 from public.profiles where whatsapp = new.whatsapp and id <> new.id) then
    if tg_op = 'INSERT' then
      new.whatsapp := null;
    else
      raise exception 'Ce numéro est déjà utilisé par un autre compte.'
        using errcode = '23505', hint = 'whatsapp';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.profiles_phone_unique_guard() from public, anon, authenticated;

drop trigger if exists trg_profiles_phone_unique on public.profiles;
create trigger trg_profiles_phone_unique
before insert or update of whatsapp on public.profiles
for each row execute function public.profiles_phone_unique_guard();

-- ---------------------------------------------------------------------------
-- 3) Index unique partiel
-- ---------------------------------------------------------------------------
create unique index if not exists profiles_whatsapp_unique
  on public.profiles (whatsapp)
  where whatsapp is not null;

-- ---------------------------------------------------------------------------
-- 4) Vérification avant inscription
-- ---------------------------------------------------------------------------
-- Vrai si le numéro est libre (ou appartient déjà à l'appelant connecté).
-- Un numéro invalide renvoie vrai : la validation du format est faite
-- ailleurs, cette fonction ne répond qu'à « est-il déjà pris ? ».
create or replace function public.phone_is_available(p_whatsapp text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1 from public.profiles
    where whatsapp = public.profile_normalize_phone(p_whatsapp)
      and id is distinct from auth.uid()
  );
$$;

revoke all on function public.phone_is_available(text) from public;
grant execute on function public.phone_is_available(text) to anon, authenticated;
