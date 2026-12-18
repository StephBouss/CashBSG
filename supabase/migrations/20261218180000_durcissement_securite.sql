-- Durcissement de la sécurité de la base (audit du 18 décembre 2026).
--
-- Les règles RLS protègent déjà chaque ligne. Cette migration retire les
-- privilèges dont personne n'a besoin, pour qu'une future erreur de règle ne
-- suffise pas à ouvrir une brèche (défense en profondeur).
--
--   1. ai_messages : seul le serveur (fonction ai-advisor, clé service_role)
--      écrit l'historique. Un utilisateur ne peut plus fabriquer de faux
--      messages « assistant », qui étaient renvoyés à l'IA comme historique
--      et faussaient le coût IA (tokens_used) lu par le tableau admin.
--      PRÉREQUIS : déployer ai-advisor (version qui écrit avec le client
--      admin) AVANT d'appliquer cette migration.
--   2. notifications : seules les fonctions serveur (SECURITY DEFINER) en
--      créent ; la règle d'insertion côté utilisateur ne servait pas.
--   3. Visiteurs anonymes (anon) : plus aucun accès direct aux tables, sauf
--      la lecture de plan_catalog. Plus d'exécution de fonction, sauf les
--      fonctions publiques (grille tarifaire, offre fondateur, phase de test,
--      avis bêta, paiement test).
--   4. Utilisateurs connectés (authenticated) : un privilège de table n'est
--      gardé que si une règle RLS l'autorise. Sans règle, la RLS bloquait
--      déjà tout : ce retrait ne change aucun comportement.
--   5. TRUNCATE, TRIGGER, REFERENCES retirés partout (TRUNCATE échappe à la RLS).
--   6. Fonctions de déclencheur : plus exécutables directement (cela
--      n'empêche pas les déclencheurs de fonctionner).
--   7. Longueurs maximales sur les textes saisis par l'utilisateur.
--   8. client_errors : textes tronqués à l'insertion (journal borné).
--
-- Retour arrière (si besoin) :
--   create policy "ai_messages_insert_own" on public.ai_messages for insert with check (auth.uid() = user_id);
--   create policy "notifications_insert_own" on public.notifications for insert with check (auth.uid() = user_id);
--   grant all on all tables in schema public to anon, authenticated;
--   grant all on all sequences in schema public to anon, authenticated;
--   grant execute on all functions in schema public to anon, authenticated;
--   alter default privileges in schema public grant all on tables to anon, authenticated;
--   drop trigger if exists trg_client_errors_truncate on public.client_errors;
--   drop function if exists public.truncate_client_error();
--   alter table ... drop constraint ..._len (voir la section 7).

-- 1 et 2. Règles d'insertion devenues inutiles -----------------------------
drop policy if exists "ai_messages_insert_own" on public.ai_messages;
drop policy if exists "notifications_insert_own" on public.notifications;

-- 3. Visiteurs anonymes ----------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
grant select on public.plan_catalog to anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;

-- 4. Utilisateurs connectés : privilèges alignés sur les règles RLS ---------
do $$
declare
  t record;
  c text;
begin
  for t in
    select cl.relname
    from pg_class cl
    join pg_namespace n on n.oid = cl.relnamespace
    where n.nspname = 'public' and cl.relkind in ('r', 'p') and cl.relrowsecurity
  loop
    foreach c in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] loop
      if not exists (
        select 1 from pg_policies p
        where p.schemaname = 'public'
          and p.tablename = t.relname
          and p.cmd in (c, 'ALL')
          and p.roles && array['public', 'authenticated']::name[]
      ) then
        execute format('revoke %s on public.%I from authenticated', c, t.relname);
      end if;
    end loop;
  end loop;
end $$;

-- 5. Privilèges sans usage applicatif --------------------------------------
revoke truncate, trigger, references on all tables in schema public from public, anon, authenticated;
alter default privileges in schema public revoke truncate, trigger, references on tables from anon, authenticated;

-- 3 (suite) et 6. Fonctions --------------------------------------------------
-- Les rôles qui exécutaient une fonction grâce au droit implicite PUBLIC
-- reçoivent un droit explicite, pour que le retrait de PUBLIC ne change rien
-- pour eux. Seuls anon et les fonctions de déclencheur perdent l'accès.
do $$
declare
  f record;
  r text;
begin
  for f in
    select p.oid, p.prorettype
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
  loop
    if f.prorettype in ('trigger'::regtype, 'event_trigger'::regtype) then
      execute format('revoke execute on function %s from public, anon, authenticated', f.oid::regprocedure);
      continue;
    end if;
    foreach r in array array['authenticated', 'service_role', 'supabase_auth_admin'] loop
      if exists (select 1 from pg_roles where rolname = r)
         and has_function_privilege(r, f.oid, 'execute') then
        execute format('grant execute on function %s to %I', f.oid::regprocedure, r);
      end if;
    end loop;
    execute format('revoke execute on function %s from public, anon', f.oid::regprocedure);
  end loop;
end $$;

-- Fonctions publiques, appelées avant la connexion.
do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.get_plan_catalog()',
    'public.get_founder_offer()',
    'public.get_beta_test()',
    'public.get_payment_test()',
    'public.submit_beta_feedback(text, text, text, text, integer, integer, text, text[], text[], text, text, text)'
  ] loop
    if to_regprocedure(fn) is not null then
      execute format('grant execute on function %s to anon', fn);
    end if;
  end loop;
end $$;

-- 7. Longueurs maximales -----------------------------------------------------
alter table public.profiles
  add constraint profiles_nom_len check (nom is null or char_length(nom) <= 200),
  add constraint profiles_devise_len check (devise is null or char_length(devise) <= 8),
  add constraint profiles_langue_len check (langue is null or char_length(langue) <= 10),
  add constraint profiles_theme_len check (theme is null or char_length(theme) <= 32);

alter table public.categories
  add constraint categories_nom_len check (nom is null or char_length(nom) <= 200),
  add constraint categories_couleur_len check (couleur is null or char_length(couleur) <= 32),
  add constraint categories_icone_len check (icone is null or char_length(icone) <= 64);

alter table public.expenses
  add constraint expenses_nom_len check (nom is null or char_length(nom) <= 200),
  add constraint expenses_priorite_len check (priorite is null or char_length(priorite) <= 32);

alter table public.incomes
  add constraint incomes_nom_len check (nom is null or char_length(nom) <= 200),
  add constraint incomes_frequence_len check (frequence is null or char_length(frequence) <= 32);

alter table public.goals
  add constraint goals_label_len check (label is null or char_length(label) <= 200),
  add constraint goals_icone_len check (icone is null or char_length(icone) <= 64),
  add constraint goals_couleur_len check (couleur is null or char_length(couleur) <= 32);

alter table public.goal_contributions
  add constraint goal_contributions_note_len check (note is null or char_length(note) <= 1000),
  add constraint goal_contributions_idem_len check (idempotency_key is null or char_length(idempotency_key) <= 128);

alter table public.savings_accounts
  add constraint savings_accounts_nom_len check (nom is null or char_length(nom) <= 200);

alter table public.recurring_transactions
  add constraint recurring_transactions_nom_len check (char_length(nom) <= 200),
  add constraint recurring_transactions_priorite_len check (priorite is null or char_length(priorite) <= 32);

-- 8. Journal d'erreurs borné ----------------------------------------------------
create or replace function public.truncate_client_error()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.message    := left(new.message, 2000);
  new.stack      := left(new.stack, 8000);
  new.url        := left(new.url, 2000);
  new.user_agent := left(new.user_agent, 512);
  return new;
end;
$$;
revoke execute on function public.truncate_client_error() from public, anon, authenticated;

drop trigger if exists trg_client_errors_truncate on public.client_errors;
create trigger trg_client_errors_truncate
  before insert on public.client_errors
  for each row execute function public.truncate_client_error();
