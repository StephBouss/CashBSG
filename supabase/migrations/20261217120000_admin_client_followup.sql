-- Fiche client pour les administrateurs (décision du 17/12/2026).
--
-- 1) admin_client_notes : notes de suivi internes, visibles des seuls admins
--    (aucune politique RLS : accès uniquement via les fonctions ci-dessous).
-- 2) admin_get_client(user_id) : tout le dossier d'un compte en un appel
--    (profil, connexion, formule, activité, paiements, demandes, mois offerts,
--    parrainage, notes, journal d'audit).
-- 3) admin_update_client(...) : modifie nom, pays, devise, WhatsApp, formule
--    et échéance ; journalisé dans admin_audit_log.
-- 4) admin_add_client_note / admin_delete_client_note.
--
-- La suppression d'un compte passe par l'Edge Function admin-delete-user
-- (API Admin GoTrue), pas par SQL.
--
-- Rollback :
--   drop function if exists public.admin_delete_client_note(uuid);
--   drop function if exists public.admin_add_client_note(uuid, text);
--   drop function if exists public.admin_update_client(uuid, text, text, text, text, text, timestamptz);
--   drop function if exists public.admin_get_client(uuid);
--   drop table if exists public.admin_client_notes;

create table if not exists public.admin_client_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  admin_id uuid references auth.users(id) on delete set null,
  note text not null check (char_length(btrim(note)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists admin_client_notes_user_idx on public.admin_client_notes (user_id, created_at desc);
alter table public.admin_client_notes enable row level security;
revoke all on table public.admin_client_notes from anon, authenticated;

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
      'email', v_auth.email,
      'pays', v_profile.pays,
      'devise', coalesce(v_profile.devise, 'FCFA'),
      'whatsapp', v_profile.whatsapp,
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

create or replace function public.admin_update_client(
  p_user_id uuid,
  p_nom text,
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
begin
  if not public.is_current_user_admin() then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;
  select * into v_old from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Utilisateur introuvable.' using errcode = 'P0002';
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

  if v_old.nom is distinct from nullif(btrim(p_nom), '') then v_changes := array_append(v_changes, 'nom'); end if;
  if v_old.pays is distinct from nullif(btrim(p_pays), '') then v_changes := array_append(v_changes, 'pays'); end if;
  if v_old.devise is distinct from btrim(p_devise) then v_changes := array_append(v_changes, 'devise'); end if;
  if v_old.whatsapp is distinct from nullif(btrim(p_whatsapp), '') then v_changes := array_append(v_changes, 'whatsapp'); end if;
  if v_old.plan is distinct from p_plan then v_changes := array_append(v_changes, ('formule ' || v_old.plan || '→' || p_plan)); end if;
  if v_old.plan_expires_at is distinct from (case when p_plan = 'free' then null else p_plan_expires_at end) then
    v_changes := array_append(v_changes, 'échéance');
  end if;
  if array_length(v_changes, 1) is null then
    return;
  end if;

  update public.profiles set
    nom = nullif(btrim(p_nom), ''),
    pays = nullif(btrim(p_pays), ''),
    devise = btrim(p_devise),
    whatsapp = nullif(btrim(p_whatsapp), ''),
    plan = p_plan,
    plan_expires_at = case when p_plan = 'free' then null else p_plan_expires_at end,
    updated_at = now()
  where id = p_user_id;

  insert into public.admin_audit_log (admin_id, action)
  values (auth.uid(), 'client_modifie:' || p_user_id || ':' || array_to_string(v_changes, ', '));
end;
$$;

create or replace function public.admin_add_client_note(p_user_id uuid, p_note text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.is_current_user_admin() then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;
  if coalesce(char_length(btrim(p_note)), 0) not between 1 and 2000 then
    raise exception 'La note doit faire entre 1 et 2000 caractères.' using errcode = '22023';
  end if;
  insert into public.admin_client_notes (user_id, admin_id, note)
  values (p_user_id, auth.uid(), btrim(p_note))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.admin_delete_client_note(p_note_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_current_user_admin() then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;
  delete from public.admin_client_notes where id = p_note_id;
end;
$$;

revoke all on function public.admin_get_client(uuid) from public, anon;
revoke all on function public.admin_update_client(uuid, text, text, text, text, text, timestamptz) from public, anon;
revoke all on function public.admin_add_client_note(uuid, text) from public, anon;
revoke all on function public.admin_delete_client_note(uuid) from public, anon;
grant execute on function public.admin_get_client(uuid) to authenticated;
grant execute on function public.admin_update_client(uuid, text, text, text, text, text, timestamptz) to authenticated;
grant execute on function public.admin_add_client_note(uuid, text) to authenticated;
grant execute on function public.admin_delete_client_note(uuid) to authenticated;
