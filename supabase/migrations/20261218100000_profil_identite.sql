-- Identité du profil : prénom, nom de famille, pays, téléphone, acceptation des CGU.
--
-- Objectif
--   1) Nouvelles colonnes profiles.prenom, profiles.nom_famille,
--      profiles.terms_accepted_at. `nom` reste la colonne d'affichage utilisée
--      partout : un trigger la recalcule (prénom + nom) dès que les deux sont
--      remplis. `pays` et `whatsapp` sont réutilisés ; whatsapp est stocké au
--      format international « +<indicatif><numéro> ».
--   2) Contraintes (ajoutées NOT VALID, validées si les données existantes
--      passent) : prénom/nom 1–60 caractères, pays dans la liste COUNTRIES de
--      l'app (src/lib/preferences.ts, OTHER compris), téléphone ^\+[1-9][0-9]{6,14}$.
--   3) Rattrapage : `nom` découpé (1er mot → prénom, reste → nom de famille) ;
--      anciens numéros normalisés (espaces, tirets, points, parenthèses retirés,
--      00 → +), ceux encore invalides passent à null.
--   4) handle_new_user() réécrit : même comportement qu'en 20261214090000
--      (profil, 9 catégories, Pro pendant la phase de test) + lecture
--      prudente des métadonnées d'inscription. Ces métadonnées sont modifiables
--      par l'utilisateur : chaque valeur est revalidée, une valeur invalide
--      devient null (l'inscription n'échoue jamais) et aucun droit (plan,
--      admin, dates) n'en est tiré. Seuls prenom, nom/nom_famille, pays,
--      whatsapp et terms_accepted sont lus ; pour Google : given_name /
--      family_name, sinon full_name / name découpé. Pays, téléphone et CGU ne
--      viennent jamais de Google.
--   5) complete_my_profile(...) : complète le profil de l'appelant (popup
--      « Complétez votre profil », page Paramètres).
--   6) terms_accepted_at n'est modifiable que par complete_my_profile (et
--      handle_new_user) : protégé contre l'écriture directe.
--   7) admin_get_client / admin_update_client : prénom, nom de famille, date
--      d'acceptation des CGU ; la journalisation des changements est conservée.
--
-- Rollback
--   drop function if exists public.complete_my_profile(text, text, text, text, boolean);
--   drop function if exists public.admin_update_client(uuid, text, text, text, text, text, text, timestamptz);
--   -- puis rejouer admin_update_client / admin_get_client de 20261217120000_admin_client_followup.sql
--   -- et handle_new_user de 20261214090000_beta_test_phase.sql
--   drop trigger if exists trg_profiles_identity on public.profiles;
--   drop function if exists public.profiles_identity_guard();
--   drop function if exists public.profile_valid_name(text);
--   drop function if exists public.profile_valid_country(text);
--   drop function if exists public.profile_valid_phone(text);
--   drop function if exists public.profile_normalize_phone(text);
--   alter table public.profiles
--     drop constraint if exists profiles_prenom_len,
--     drop constraint if exists profiles_nom_famille_len,
--     drop constraint if exists profiles_pays_known,
--     drop constraint if exists profiles_whatsapp_e164,
--     drop column if exists prenom,
--     drop column if exists nom_famille,
--     drop column if exists terms_accepted_at;
--   (les numéros normalisés/effacés par le rattrapage ne sont pas restaurés.)

-- ---------------------------------------------------------------------------
-- 1) Colonnes
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists prenom text;
alter table public.profiles add column if not exists nom_famille text;
alter table public.profiles add column if not exists terms_accepted_at timestamptz;

-- ---------------------------------------------------------------------------
-- 2) Fonctions de validation (une seule définition, réutilisée partout)
-- ---------------------------------------------------------------------------
-- Prénom / nom : 1–60 caractères après btrim, sans chiffre, ni caractère de
-- contrôle, ni symbole (le front applique en plus « lettres, espaces,
-- apostrophes, tirets »).
create or replace function public.profile_valid_name(p text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p is not null
     and char_length(btrim(p)) between 1 and 60
     and btrim(p) !~ '[0-9[:cntrl:]<>{}()\[\]@#$%^&*=+_|\\/":;!?,.~`]';
$$;

-- Codes de src/lib/preferences.ts (COUNTRIES). Tenus en phase par
-- src/lib/profileIdentity.test.ts, qui relit ce fichier.
create or replace function public.profile_valid_country(p text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p = any (array[
    'SN','CI','ML','BF','BJ','TG','NE','GW','CM','GA','CG','CD','TD','CF','GQ',
    'GN','MR','MA','DZ','TN','EG','NG','GH','SA','AE','FR','BE','CH','CA','GB',
    'US','ES','CN','OTHER'
  ]::text[]);
$$;

create or replace function public.profile_valid_phone(p text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p ~ '^\+[1-9][0-9]{6,14}$';
$$;

-- Retire espaces, tirets, points, parenthèses ; 00 en tête → +.
create or replace function public.profile_normalize_phone(p text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when p is null then null
    else regexp_replace(regexp_replace(p, '[[:space:].()-]', '', 'g'), '^00', '+')
  end;
$$;

-- ---------------------------------------------------------------------------
-- 3) Rattrapage des données existantes (avant les contraintes)
-- ---------------------------------------------------------------------------
update public.profiles
set prenom = left(split_part(btrim(regexp_replace(nom, '\s+', ' ', 'g')), ' ', 1), 60),
    nom_famille = nullif(left(btrim(substr(
      btrim(regexp_replace(nom, '\s+', ' ', 'g')),
      char_length(split_part(btrim(regexp_replace(nom, '\s+', ' ', 'g')), ' ', 1)) + 1
    )), 60), '')
where prenom is null and nom_famille is null and nullif(btrim(nom), '') is not null;

update public.profiles
set whatsapp = case
  when public.profile_valid_phone(public.profile_normalize_phone(whatsapp))
    then public.profile_normalize_phone(whatsapp)
  else null
end
where whatsapp is not null;

update public.profiles set whatsapp = null where whatsapp is not null and btrim(whatsapp) = '';

-- ---------------------------------------------------------------------------
-- 4) Contraintes : NOT VALID, puis validées si les données passent
-- ---------------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_prenom_len;
alter table public.profiles add constraint profiles_prenom_len
  check (prenom is null or char_length(btrim(prenom)) between 1 and 60) not valid;
alter table public.profiles drop constraint if exists profiles_nom_famille_len;
alter table public.profiles add constraint profiles_nom_famille_len
  check (nom_famille is null or char_length(btrim(nom_famille)) between 1 and 60) not valid;
alter table public.profiles drop constraint if exists profiles_pays_known;
alter table public.profiles add constraint profiles_pays_known
  check (pays is null or public.profile_valid_country(pays)) not valid;
alter table public.profiles drop constraint if exists profiles_whatsapp_e164;
alter table public.profiles add constraint profiles_whatsapp_e164
  check (whatsapp is null or public.profile_valid_phone(whatsapp)) not valid;

do $$
declare
  c text;
begin
  foreach c in array array['profiles_prenom_len', 'profiles_nom_famille_len', 'profiles_pays_known', 'profiles_whatsapp_e164'] loop
    begin
      execute format('alter table public.profiles validate constraint %I', c);
    exception when check_violation then
      raise notice 'Contrainte % laissée NOT VALID : des données existantes ne la respectent pas.', c;
    end;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5) Trigger : nom d'affichage + protection de terms_accepted_at
-- ---------------------------------------------------------------------------
create or replace function public.profiles_identity_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- La date d'acceptation des CGU ne s'écrit que via complete_my_profile()
  -- ou handle_new_user() (garde levée par app.bypass_privilege_guard).
  if tg_op = 'UPDATE'
     and coalesce(auth.role(), '') <> 'service_role'
     and coalesce(current_setting('app.bypass_privilege_guard', true), 'off') <> 'on' then
    new.terms_accepted_at := old.terms_accepted_at;
  end if;
  if tg_op = 'INSERT' and coalesce(auth.role(), '') in ('anon', 'authenticated') then
    new.terms_accepted_at := null;
  end if;

  new.prenom := nullif(btrim(new.prenom), '');
  new.nom_famille := nullif(btrim(new.nom_famille), '');
  if new.prenom is not null and new.nom_famille is not null then
    new.nom := btrim(new.prenom || ' ' || new.nom_famille);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_identity on public.profiles;
create trigger trg_profiles_identity
before insert or update on public.profiles
for each row execute function public.profiles_identity_guard();

-- Recalcule `nom` pour les profils rattrapés ci-dessus.
update public.profiles set prenom = prenom where prenom is not null and nom_famille is not null;

-- ---------------------------------------------------------------------------
-- 6) handle_new_user : comportement de 20261214090000 + métadonnées validées
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_provider text := coalesce(new.raw_app_meta_data ->> 'provider', 'email');
  v_is_email boolean := v_provider = 'email';
  v_full text;
  v_first text;
  v_rest text;
  v_prenom text;
  v_nom_famille text;
  v_pays text;
  v_whatsapp text;
  v_terms timestamptz;
  v_nom text;
begin
  -- Valeurs lues une à une, jamais de cast qui pourrait faire échouer
  -- l'inscription : tout ce qui n'est pas une chaîne valide devient null.
  if jsonb_typeof(v_meta -> 'prenom') = 'string' and public.profile_valid_name(v_meta ->> 'prenom') then
    v_prenom := btrim(v_meta ->> 'prenom');
  end if;
  if jsonb_typeof(v_meta -> 'nom_famille') = 'string' and public.profile_valid_name(v_meta ->> 'nom_famille') then
    v_nom_famille := btrim(v_meta ->> 'nom_famille');
  elsif jsonb_typeof(v_meta -> 'nom') = 'string' and public.profile_valid_name(v_meta ->> 'nom') then
    v_nom_famille := btrim(v_meta ->> 'nom');
  end if;

  -- Google (ou autre fournisseur) : given_name / family_name, sinon full_name
  -- ou name découpé (1er mot → prénom, reste → nom).
  if v_prenom is null and jsonb_typeof(v_meta -> 'given_name') = 'string'
     and public.profile_valid_name(v_meta ->> 'given_name') then
    v_prenom := btrim(v_meta ->> 'given_name');
  end if;
  if v_nom_famille is null and jsonb_typeof(v_meta -> 'family_name') = 'string'
     and public.profile_valid_name(v_meta ->> 'family_name') then
    v_nom_famille := btrim(v_meta ->> 'family_name');
  end if;
  if jsonb_typeof(v_meta -> 'full_name') = 'string' then
    v_full := btrim(regexp_replace(v_meta ->> 'full_name', '\s+', ' ', 'g'));
  elsif jsonb_typeof(v_meta -> 'name') = 'string' then
    v_full := btrim(regexp_replace(v_meta ->> 'name', '\s+', ' ', 'g'));
  end if;
  if v_full is not null and v_full <> '' then
    v_first := split_part(v_full, ' ', 1);
    v_rest := nullif(btrim(substr(v_full, char_length(v_first) + 1)), '');
    if v_prenom is null and public.profile_valid_name(v_first) then
      v_prenom := v_first;
    end if;
    if v_nom_famille is null and v_rest is not null and public.profile_valid_name(v_rest) then
      v_nom_famille := v_rest;
    end if;
    if char_length(v_full) <= 120 then
      v_nom := v_full;
    end if;
  end if;
  if v_nom is null then
    v_nom := v_prenom;
  end if;

  -- Pays, téléphone et CGU : uniquement depuis le formulaire d'inscription
  -- par email, jamais depuis un fournisseur OAuth.
  if v_is_email then
    if jsonb_typeof(v_meta -> 'pays') = 'string' and public.profile_valid_country(v_meta ->> 'pays') then
      v_pays := v_meta ->> 'pays';
    end if;
    if jsonb_typeof(v_meta -> 'whatsapp') = 'string'
       and public.profile_valid_phone(public.profile_normalize_phone(v_meta ->> 'whatsapp')) then
      v_whatsapp := public.profile_normalize_phone(v_meta ->> 'whatsapp');
    end if;
    -- Une date fournie par le client n'est jamais reprise : seule l'heure
    -- du serveur fait foi.
    if v_meta -> 'terms_accepted' = 'true'::jsonb then
      v_terms := now();
    end if;
  end if;

  insert into public.profiles (id, nom, prenom, nom_famille, pays, whatsapp, terms_accepted_at)
  values (new.id, v_nom, v_prenom, v_nom_famille, v_pays, v_whatsapp, v_terms);

  insert into public.categories (user_id, nom, type) values
    (new.id, 'Salaire', 'revenu'),
    (new.id, 'Freelance / Activité annexe', 'revenu'),
    (new.id, 'Logement', 'depense'),
    (new.id, 'Transport', 'depense'),
    (new.id, 'Nourriture', 'depense'),
    (new.id, 'Assurances & remboursements', 'depense'),
    (new.id, 'Soins & vie courante', 'depense'),
    (new.id, 'Loisirs & sorties', 'depense'),
    (new.id, 'Imprévus / autres', 'depense');

  if public.beta_test_active() then
    perform set_config('app.bypass_privilege_guard', 'on', true);
    update public.profiles
    set plan = 'pro', plan_expires_at = public.beta_test_ends_at()
    where id = new.id;
    perform set_config('app.bypass_privilege_guard', 'off', true);
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7) complete_my_profile : popup « Complétez votre profil » et Paramètres
-- ---------------------------------------------------------------------------
-- Les erreurs portent le champ concerné dans HINT (prenom, nom, pays,
-- whatsapp, terms) pour que le front l'affiche sous le bon champ.
create or replace function public.complete_my_profile(
  p_prenom text,
  p_nom text,
  p_pays text,
  p_whatsapp text,
  p_accept_terms boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_terms timestamptz;
  v_phone text := public.profile_normalize_phone(p_whatsapp);
begin
  if v_uid is null then
    raise exception 'Vous devez être connecté.' using errcode = '42501';
  end if;
  if not public.profile_valid_name(p_prenom) then
    raise exception 'Prénom invalide (1 à 60 lettres).' using errcode = '22023', hint = 'prenom';
  end if;
  if not public.profile_valid_name(p_nom) then
    raise exception 'Nom invalide (1 à 60 lettres).' using errcode = '22023', hint = 'nom';
  end if;
  if not coalesce(public.profile_valid_country(p_pays), false) then
    raise exception 'Pays invalide.' using errcode = '22023', hint = 'pays';
  end if;
  if not coalesce(public.profile_valid_phone(v_phone), false) then
    raise exception 'Numéro de téléphone invalide.' using errcode = '22023', hint = 'whatsapp';
  end if;

  select terms_accepted_at into v_terms from public.profiles where id = v_uid for update;
  if not found then
    raise exception 'Profil introuvable.' using errcode = 'P0002';
  end if;
  if v_terms is null and coalesce(p_accept_terms, false) is not true then
    raise exception 'Vous devez accepter les CGU et la politique de confidentialité.'
      using errcode = '22023', hint = 'terms';
  end if;

  perform set_config('app.bypass_privilege_guard', 'on', true);
  update public.profiles set
    prenom = btrim(p_prenom),
    nom_famille = btrim(p_nom),
    pays = p_pays,
    whatsapp = v_phone,
    terms_accepted_at = coalesce(v_terms, now()),
    updated_at = now()
  where id = v_uid;
  perform set_config('app.bypass_privilege_guard', 'off', true);
end;
$$;

revoke all on function public.complete_my_profile(text, text, text, text, boolean) from public, anon;
grant execute on function public.complete_my_profile(text, text, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) Fiche client administrateur
-- ---------------------------------------------------------------------------
create or replace function public.admin_get_client(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_auth auth.users%rowtype;
begin
  if not public.is_current_user_admin() then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = p_user_id;
  select * into v_auth from auth.users where id = p_user_id;
  if v_auth.id is null then
    raise exception 'Utilisateur introuvable.' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'profile', jsonb_build_object(
      'id', p_user_id,
      'nom', v_profile.nom,
      'prenom', v_profile.prenom,
      'nom_famille', v_profile.nom_famille,
      'email', v_auth.email,
      'pays', v_profile.pays,
      'devise', coalesce(v_profile.devise, 'FCFA'),
      'whatsapp', v_profile.whatsapp,
      'terms_accepted_at', v_profile.terms_accepted_at,
      'plan', coalesce(v_profile.plan, 'free'),
      'plan_expires_at', v_profile.plan_expires_at,
      'is_admin', coalesce(v_profile.is_admin, false),
      'founder_price_locked', coalesce(v_profile.founder_price_locked, false),
      'created_at', v_auth.created_at,
      'last_sign_in_at', v_auth.last_sign_in_at,
      'email_confirmed_at', v_auth.email_confirmed_at
    ),
    'activity', jsonb_build_object(
      'incomes', (select count(*) from public.incomes where user_id = p_user_id and deleted_at is null),
      'expenses', (select count(*) from public.expenses where user_id = p_user_id and deleted_at is null),
      'goals', (select count(*) from public.goals where user_id = p_user_id),
      'ai_questions', (select count(*) from public.ai_messages where user_id = p_user_id and role = 'user'),
      'last_income_at', (select max(created_at) from public.incomes where user_id = p_user_id),
      'last_expense_at', (select max(created_at) from public.expenses where user_id = p_user_id)
    ),
    'payments', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select id, plan, billing_period, months, amount_xaf, offer_code, status, created_at, paid_at, plan_expires_at
        from public.payments where user_id = p_user_id order by created_at desc limit 20
      ) x), '[]'::jsonb),
    'upgrade_requests', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select id, requested_plan, billing_period, status, created_at, processed_at
        from public.upgrade_requests where user_id = p_user_id order by created_at desc limit 20
      ) x), '[]'::jsonb),
    'free_months', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select id, source, reason, created_at, applied_at
        from public.free_month_credits where user_id = p_user_id order by created_at desc limit 20
      ) x), '[]'::jsonb),
    'referral', jsonb_build_object(
      'referred_by', (
        select coalesce(p.nom, u.email) from public.referrals r
        join auth.users u on u.id = r.referrer_id
        left join public.profiles p on p.id = r.referrer_id
        where r.referred_id = p_user_id limit 1),
      'referrals', (select count(*) from public.referrals where referrer_id = p_user_id)
    ),
    'notes', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select n.id, n.note, n.created_at, coalesce(p.nom, u.email) as admin
        from public.admin_client_notes n
        left join auth.users u on u.id = n.admin_id
        left join public.profiles p on p.id = n.admin_id
        where n.user_id = p_user_id order by n.created_at desc limit 50
      ) x), '[]'::jsonb),
    'audit', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
        select a.action, a.created_at, coalesce(p.nom, u.email) as admin
        from public.admin_audit_log a
        left join auth.users u on u.id = a.admin_id
        left join public.profiles p on p.id = a.admin_id
        where a.action like '%' || p_user_id::text || '%'
        order by a.created_at desc limit 20
      ) x), '[]'::jsonb)
  );
end;
$$;

-- Nouvelle signature : prénom et nom de famille remplacent `nom` (recalculé
-- par le trigger). L'ancienne signature est retirée.
drop function if exists public.admin_update_client(uuid, text, text, text, text, text, timestamptz);

create or replace function public.admin_update_client(
  p_user_id uuid,
  p_prenom text,
  p_nom_famille text,
  p_pays text,
  p_devise text,
  p_whatsapp text,
  p_plan text,
  p_plan_expires_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old public.profiles%rowtype;
  v_changes text[] := '{}';
  v_prenom text := nullif(btrim(p_prenom), '');
  v_nom_famille text := nullif(btrim(p_nom_famille), '');
  v_pays text := nullif(btrim(p_pays), '');
  v_whatsapp text := public.profile_normalize_phone(nullif(btrim(p_whatsapp), ''));
begin
  if not public.is_current_user_admin() then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;
  select * into v_old from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Utilisateur introuvable.' using errcode = 'P0002';
  end if;
  if v_prenom is not null and not public.profile_valid_name(v_prenom) then
    raise exception 'Prénom invalide (1 à 60 lettres).' using errcode = '22023', hint = 'prenom';
  end if;
  if v_nom_famille is not null and not public.profile_valid_name(v_nom_famille) then
    raise exception 'Nom invalide (1 à 60 lettres).' using errcode = '22023', hint = 'nom';
  end if;
  if v_pays is not null and not public.profile_valid_country(v_pays) then
    raise exception 'Pays invalide.' using errcode = '22023', hint = 'pays';
  end if;
  if v_whatsapp is not null and not public.profile_valid_phone(v_whatsapp) then
    raise exception 'Numéro de téléphone invalide (format +241…).' using errcode = '22023', hint = 'whatsapp';
  end if;
  if coalesce(btrim(p_devise), '') = '' or char_length(p_devise) > 10 then
    raise exception 'Devise invalide.' using errcode = '22023';
  end if;
  if p_plan is null or (p_plan <> 'free' and not exists (select 1 from public.plan_catalog where plan = p_plan)) then
    raise exception 'Formule invalide.' using errcode = '22023';
  end if;
  if p_plan <> 'free' and (p_plan_expires_at is null or p_plan_expires_at <= now()) then
    raise exception 'Une formule payante doit avoir une échéance dans le futur.' using errcode = '22023';
  end if;

  if v_old.prenom is distinct from v_prenom then v_changes := array_append(v_changes, 'prénom'); end if;
  if v_old.nom_famille is distinct from v_nom_famille then v_changes := array_append(v_changes, 'nom'); end if;
  if v_old.pays is distinct from v_pays then v_changes := array_append(v_changes, 'pays'); end if;
  if v_old.devise is distinct from btrim(p_devise) then v_changes := array_append(v_changes, 'devise'); end if;
  if v_old.whatsapp is distinct from v_whatsapp then v_changes := array_append(v_changes, 'whatsapp'); end if;
  if v_old.plan is distinct from p_plan then v_changes := array_append(v_changes, ('formule ' || v_old.plan || '→' || p_plan)); end if;
  if v_old.plan_expires_at is distinct from (case when p_plan = 'free' then null else p_plan_expires_at end) then
    v_changes := array_append(v_changes, 'échéance');
  end if;
  if array_length(v_changes, 1) is null then
    return;
  end if;

  update public.profiles set
    prenom = v_prenom,
    nom_famille = v_nom_famille,
    -- Un seul des deux renseigné : `nom` suit ce qui est saisi.
    nom = case
      when v_prenom is not null and v_nom_famille is not null then nom
      else coalesce(v_prenom, v_nom_famille, nom)
    end,
    pays = v_pays,
    devise = btrim(p_devise),
    whatsapp = v_whatsapp,
    plan = p_plan,
    plan_expires_at = case when p_plan = 'free' then null else p_plan_expires_at end,
    updated_at = now()
  where id = p_user_id;

  insert into public.admin_audit_log (admin_id, action)
  values (auth.uid(), 'client_modifie:' || p_user_id || ':' || array_to_string(v_changes, ', '));
end;
$$;

revoke all on function public.admin_update_client(uuid, text, text, text, text, text, text, timestamptz) from public, anon;
grant execute on function public.admin_update_client(uuid, text, text, text, text, text, text, timestamptz) to authenticated;

-- Les validateurs restent exécutables : les contraintes CHECK s'évaluent avec
-- les droits de l'utilisateur qui écrit (ils sont purs et sans effet de bord).
revoke all on function public.profiles_identity_guard() from public, anon, authenticated;
