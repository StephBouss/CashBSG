-- Grille v2 — Phase 4 : croissance.
--
-- 1) Parrainage
--    referral_codes  : un code par utilisateur, créé à la demande
--                      (get_my_referral_code()).
--    referrals       : un filleul n'a qu'un parrain (referred_id unique).
--                      signed_up → converted (première activation payante du
--                      filleul, validée par un admin) → rewarded (mois
--                      offert effectivement appliqué au parrain).
--    claim_referral(code) : appelé par le filleul juste après son inscription.
--
-- 2) Mois offerts (free_month_credits)
--    Une ligne = un mois offert, en attente tant que applied_at est null.
--    Sources : 'referral' (une seule par filleul : unique sur referral_id),
--    'guarantee' et 'admin' (admin_grant_free_month()). Les crédits sont
--    consommés au PROCHAIN renouvellement : admin_activate_upgrade() ajoute
--    autant de mois que de crédits en attente.
--
-- 3) Défi « 7 jours : où part mon argent ? » (spending_challenges)
--    start_spending_challenge() l'ouvre (un seul défi par utilisateur) ;
--    generate_challenge_reminders() (pg_cron, 18 h à Libreville) pose un
--    rappel in-app par jour, du jour 1 au jour 7. Le bilan du jour 7 est
--    généré par l'Edge Function ai-advisor (action challenge_review), hors
--    quota (ai_usage kind 'monthly_review').
--
-- Aucune colonne n'est ajoutée à profiles : le garde-fou
-- protect_profile_privileges reste inchangé.
--
-- Rollback :
--   select cron.unschedule('generate-challenge-reminders-daily');
--   drop function if exists public.generate_challenge_reminders();
--   drop function if exists public.start_spending_challenge();
--   drop function if exists public.admin_grant_free_month(uuid, text, text);
--   drop function if exists public.my_growth_overview();
--   drop function if exists public.claim_referral(text);
--   drop function if exists public.get_my_referral_code();
--   drop table if exists public.spending_challenges;
--   drop table if exists public.free_month_credits;
--   drop table if exists public.referrals;
--   drop table if exists public.referral_codes;
--   puis réappliquer admin_activate_upgrade depuis 20261206090000_pricing_v2_duo.sql

-- ---------------------------------------------------------------------------
-- 1) Parrainage
-- ---------------------------------------------------------------------------
create table if not exists public.referral_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z2-9]{8}$'),
  created_at timestamptz not null default now()
);

alter table public.referral_codes enable row level security;
drop policy if exists "referral_codes_select_own" on public.referral_codes;
create policy "referral_codes_select_own" on public.referral_codes
  for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete, truncate on public.referral_codes from public, anon, authenticated;

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references auth.users(id) on delete cascade,
  referred_id uuid not null unique references auth.users(id) on delete cascade,
  status text not null default 'signed_up' check (status in ('signed_up', 'converted', 'rewarded')),
  created_at timestamptz not null default now(),
  converted_at timestamptz,
  rewarded_at timestamptz,
  check (referrer_id <> referred_id)
);

create index if not exists referrals_referrer_idx on public.referrals (referrer_id);

alter table public.referrals enable row level security;
drop policy if exists "referrals_select_referrer" on public.referrals;
create policy "referrals_select_referrer" on public.referrals
  for select to authenticated using (referrer_id = (select auth.uid()));
revoke insert, update, delete, truncate on public.referrals from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Mois offerts
-- ---------------------------------------------------------------------------
create table if not exists public.free_month_credits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('referral', 'guarantee', 'admin')),
  referral_id uuid unique references public.referrals(id) on delete set null,
  reason text,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  applied_at timestamptz,
  applied_request_id uuid
);

create index if not exists free_month_credits_pending_idx
  on public.free_month_credits (user_id) where applied_at is null;

alter table public.free_month_credits enable row level security;
drop policy if exists "free_month_credits_select_own" on public.free_month_credits;
create policy "free_month_credits_select_own" on public.free_month_credits
  for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete, truncate on public.free_month_credits from public, anon, authenticated;

-- Code à 8 caractères sans 0/O/1/I pour se dicter facilement (WhatsApp, oral).
create or replace function public.get_my_referral_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_try integer := 0;
begin
  if v_uid is null then
    raise exception 'Non authentifié.' using errcode = '42501';
  end if;

  select code into v_code from public.referral_codes where user_id = v_uid;
  if found then
    return v_code;
  end if;

  loop
    v_try := v_try + 1;
    select string_agg(substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1), '')
      into v_code
      from generate_series(1, 8);
    begin
      insert into public.referral_codes (user_id, code) values (v_uid, v_code);
      return v_code;
    exception when unique_violation then
      -- Soit le code existe déjà (on retente), soit un appel concurrent a
      -- créé celui de l'utilisateur (on le relit).
      select code into v_code from public.referral_codes where user_id = v_uid;
      if found then
        return v_code;
      end if;
      if v_try >= 10 then
        raise exception 'Impossible de générer un code de parrainage.';
      end if;
    end;
  end loop;
end;
$$;

revoke execute on function public.get_my_referral_code() from public, anon;
grant execute on function public.get_my_referral_code() to authenticated;

-- Rattache le compte courant à un parrain. Règles :
--   * pas soi-même, un seul parrain par compte (pas de changement ensuite) ;
--   * compte créé il y a moins de 7 jours ;
--   * jamais passé payant (une demande déjà validée exclut le parrainage) ;
--   * pas de parrainage croisé (A parraine B puis B parraine A).
-- Retourne un code de résultat plutôt qu'une erreur : le front ne bloque
-- jamais l'inscription pour un lien de parrainage invalide.
create or replace function public.claim_referral(p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_referrer uuid;
  v_created timestamptz;
begin
  if v_uid is null then
    raise exception 'Non authentifié.' using errcode = '42501';
  end if;

  select user_id into v_referrer
  from public.referral_codes
  where code = upper(btrim(coalesce(p_code, '')));
  if not found then
    return 'invalid_code';
  end if;
  if v_referrer = v_uid then
    return 'self';
  end if;
  if exists (select 1 from public.referrals where referred_id = v_uid) then
    return 'already_referred';
  end if;

  select created_at into v_created from auth.users where id = v_uid;
  if v_created is null or v_created < now() - interval '7 days' then
    return 'too_late';
  end if;
  if exists (select 1 from public.upgrade_requests where user_id = v_uid and status = 'validee') then
    return 'already_paid';
  end if;
  if exists (select 1 from public.referrals where referrer_id = v_uid and referred_id = v_referrer) then
    return 'cross_referral';
  end if;

  insert into public.referrals (referrer_id, referred_id)
  values (v_referrer, v_uid)
  on conflict (referred_id) do nothing;
  if not found then
    return 'already_referred';
  end if;

  insert into public.notifications (user_id, type, title, message, dedupe_key)
  values (
    v_referrer,
    'referral_signed_up',
    'Un filleul vient de s''inscrire',
    'Une personne s''est inscrite avec votre lien de parrainage. Dès qu''elle passe à une formule payante, '
      || 'vous recevez un mois offert sur votre prochain renouvellement.',
    'referral_signed_up_' || v_uid
  )
  on conflict (user_id, dedupe_key) do nothing;

  return 'ok';
end;
$$;

revoke execute on function public.claim_referral(text) from public, anon;
grant execute on function public.claim_referral(text) to authenticated;

-- Vue d'ensemble pour la page Paramètres (aucune donnée sur l'identité des
-- filleuls : uniquement des compteurs).
create or replace function public.my_growth_overview()
returns table (
  referral_code text,
  referrals_signed_up integer,
  referrals_converted integer,
  referrals_rewarded integer,
  pending_free_months integer,
  applied_free_months integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select code from public.referral_codes where user_id = auth.uid()),
    (select count(*)::int from public.referrals where referrer_id = auth.uid()),
    (select count(*)::int from public.referrals where referrer_id = auth.uid() and status in ('converted', 'rewarded')),
    (select count(*)::int from public.referrals where referrer_id = auth.uid() and status = 'rewarded'),
    (select count(*)::int from public.free_month_credits where user_id = auth.uid() and applied_at is null),
    (select count(*)::int from public.free_month_credits where user_id = auth.uid() and applied_at is not null)
  where auth.uid() is not null;
$$;

revoke execute on function public.my_growth_overview() from public, anon;
grant execute on function public.my_growth_overview() to authenticated;

-- Mois offert manuel (garantie ou geste commercial). Même mécanisme que le
-- parrainage : crédité au prochain renouvellement.
create or replace function public.admin_grant_free_month(
  p_user_id uuid,
  p_reason text default null,
  p_source text default 'admin'
)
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
  if p_source not in ('admin', 'guarantee') then
    raise exception 'Source invalide.';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Utilisateur introuvable.';
  end if;

  insert into public.free_month_credits (user_id, source, reason, granted_by)
  values (p_user_id, p_source, nullif(btrim(coalesce(p_reason, '')), ''), auth.uid())
  returning id into v_id;

  insert into public.admin_audit_log (admin_id, action)
  values (auth.uid(), 'mois_offert:' || p_user_id || ':' || p_source);

  insert into public.notifications (user_id, type, title, message, dedupe_key)
  values (
    p_user_id,
    'free_month_granted',
    'Un mois vous est offert',
    case when p_source = 'guarantee'
      then 'Au titre de la garantie Iwadu Cash, votre prochain mois est offert. Il sera ajouté à votre prochain renouvellement.'
      else 'L''équipe Iwadu Cash vous offre un mois. Il sera ajouté à votre prochain renouvellement.' end,
    'free_month_' || v_id
  )
  on conflict (user_id, dedupe_key) do nothing;

  return v_id;
end;
$$;

revoke execute on function public.admin_grant_free_month(uuid, text, text) from public, anon;
grant execute on function public.admin_grant_free_month(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Activation : reprise de la version 20261206090000_pricing_v2_duo, plus
--   (a) conversion du parrainage du compte activé (crédit d'un mois au
--       parrain, une seule fois par filleul) ;
--   (b) consommation des mois offerts en attente du compte activé.
-- ---------------------------------------------------------------------------
drop function if exists public.admin_activate_upgrade(uuid, integer);
create or replace function public.admin_activate_upgrade(p_request_id uuid, p_months integer default null)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.upgrade_requests%rowtype;
  v_profile public.profiles%rowtype;
  v_months integer;
  v_credits integer := 0;
  v_base timestamptz;
  v_expires timestamptz;
  v_founder boolean := false;
  v_referral public.referrals%rowtype;
begin
  if not public.is_current_user_admin() then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;

  select * into v_req from public.upgrade_requests where id = p_request_id for update;
  if not found then
    raise exception 'Demande introuvable.';
  end if;
  if v_req.status <> 'en_attente' then
    raise exception 'Cette demande a déjà été traitée.';
  end if;

  v_months := coalesce(p_months, case when v_req.billing_period = 'yearly' then 12 else 1 end);
  if v_months < 1 or v_months > 24 then
    raise exception 'Durée invalide (1 à 24 mois).';
  end if;

  select * into v_profile from public.profiles where id = v_req.user_id for update;

  -- (b) Mois offerts en attente : verrouillés puis consommés ici.
  perform 1 from public.free_month_credits
  where user_id = v_req.user_id and applied_at is null
  for update;
  select count(*)::int into v_credits
  from public.free_month_credits
  where user_id = v_req.user_id and applied_at is null;

  v_base := now();
  if v_profile.plan = v_req.requested_plan and v_profile.plan_expires_at > now() then
    v_base := v_profile.plan_expires_at;
  end if;
  v_expires := v_base + make_interval(months => v_months + v_credits);

  if not v_profile.founder_price_locked then
    select f.enabled and f.remaining_slots > 0 into v_founder from public.get_founder_offer() f;
  end if;

  perform set_config('app.bypass_privilege_guard', 'on', true);
  update public.profiles
  set plan = v_req.requested_plan,
      plan_expires_at = v_expires,
      founder_price_locked = founder_price_locked or coalesce(v_founder, false)
  where id = v_req.user_id;
  perform set_config('app.bypass_privilege_guard', 'off', true);

  update public.upgrade_requests
  set status = 'validee', processed_at = now(), processed_by = auth.uid()
  where id = p_request_id;

  if v_credits > 0 then
    update public.referrals r
    set status = 'rewarded', rewarded_at = now()
    from public.free_month_credits c
    where c.user_id = v_req.user_id and c.applied_at is null
      and c.referral_id = r.id and r.status = 'converted';

    update public.free_month_credits
    set applied_at = now(), applied_request_id = p_request_id
    where user_id = v_req.user_id and applied_at is null;
  end if;

  -- (a) Le compte activé était un filleul : son parrain gagne un mois.
  select * into v_referral from public.referrals
  where referred_id = v_req.user_id and status = 'signed_up'
  for update;
  if found then
    update public.referrals set status = 'converted', converted_at = now() where id = v_referral.id;

    insert into public.free_month_credits (user_id, source, referral_id, reason)
    values (v_referral.referrer_id, 'referral', v_referral.id, 'Parrainage converti')
    on conflict (referral_id) do nothing;

    insert into public.notifications (user_id, type, title, message, dedupe_key)
    values (
      v_referral.referrer_id,
      'referral_converted',
      'Vous avez gagné un mois offert',
      'Votre filleul est passé à une formule payante. Un mois offert sera ajouté à votre prochain renouvellement.',
      'referral_converted_' || v_referral.id
    )
    on conflict (user_id, dedupe_key) do nothing;
  end if;

  insert into public.admin_audit_log (admin_id, action)
  values (auth.uid(), 'activation_formule:' || v_req.id || ':' || v_req.requested_plan || ':' || v_months || 'm'
          || case when v_credits > 0 then ':+' || v_credits || 'offert' else '' end
          || case when coalesce(v_founder, false) then ':fondateur' else '' end);

  insert into public.notifications (user_id, type, title, message, dedupe_key)
  values (
    v_req.user_id,
    'plan_activated',
    'Votre formule est activée',
    'Votre formule ' || coalesce((select label from public.plan_catalog where plan = v_req.requested_plan), v_req.requested_plan)
      || ' est active jusqu''au ' || to_char(v_expires at time zone 'Africa/Libreville', 'DD/MM/YYYY') || '.'
      || case when v_credits = 1 then ' Votre mois offert a été ajouté.'
              when v_credits > 1 then ' Vos ' || v_credits || ' mois offerts ont été ajoutés.'
              else '' end
      || case when coalesce(v_founder, false) then ' Vous bénéficiez du tarif fondateur, bloqué à vie.' else '' end
      || ' Merci !',
    'plan_activated_' || v_req.id
  )
  on conflict (user_id, dedupe_key) do nothing;

  return v_expires;
end;
$$;

revoke execute on function public.admin_activate_upgrade(uuid, integer) from public, anon;
grant execute on function public.admin_activate_upgrade(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Défi « 7 jours : où part mon argent ? »
-- ---------------------------------------------------------------------------
create table if not exists public.spending_challenges (
  user_id uuid primary key references auth.users(id) on delete cascade,
  start_date date not null,
  status text not null default 'active' check (status in ('active', 'completed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists spending_challenges_active_idx
  on public.spending_challenges (start_date) where status = 'active';

alter table public.spending_challenges enable row level security;
drop policy if exists "spending_challenges_select_own" on public.spending_challenges;
create policy "spending_challenges_select_own" on public.spending_challenges
  for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete, truncate on public.spending_challenges from public, anon, authenticated;

-- Ouvre le défi (jour 1 = aujourd'hui, heure de Libreville). Idempotent : un
-- second appel renvoie la date de début existante.
create or replace function public.start_spending_challenge()
returns date
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_start date;
begin
  if v_uid is null then
    raise exception 'Non authentifié.' using errcode = '42501';
  end if;

  insert into public.spending_challenges (user_id, start_date)
  values (v_uid, (now() at time zone 'Africa/Libreville')::date)
  on conflict (user_id) do nothing;

  select start_date into v_start from public.spending_challenges where user_id = v_uid;

  insert into public.notifications (user_id, type, title, message, dedupe_key)
  values (
    v_uid,
    'challenge_reminder',
    'Défi 7 jours — jour 1',
    'C''est parti ! Notez chaque dépense du jour dans le tracker, même les petites. Dans 7 jours, Iwadu vous montre où part votre argent.',
    'challenge_' || to_char(v_start, 'YYYYMMDD') || '_day_1'
  )
  on conflict (user_id, dedupe_key) do nothing;

  return v_start;
end;
$$;

revoke execute on function public.start_spending_challenge() from public, anon;
grant execute on function public.start_spending_challenge() to authenticated;

-- Rappel quotidien des jours 1 à 7 (le jour 7 annonce le bilan). Les clés de
-- dédoublonnage rendent la fonction rejouable sans doublon.
create or replace function public.generate_challenge_reminders()
returns void
language sql
security definer
set search_path = public
as $$
  with today as (
    select (now() at time zone 'Africa/Libreville')::date as d
  ),
  due as (
    select c.user_id, c.start_date, (t.d - c.start_date) + 1 as day
    from public.spending_challenges c
    cross join today t
    where c.status = 'active'
      and t.d between c.start_date and c.start_date + 6
  )
  insert into public.notifications (user_id, type, title, message, dedupe_key)
  select
    user_id,
    'challenge_reminder',
    'Défi 7 jours — jour ' || day,
    case when day = 7
      then 'Dernier jour ! Notez vos dépenses du jour : votre bilan « Où part mon argent ? » est prêt à être révélé dans le conseiller Iwadu.'
      else 'Avez-vous noté vos dépenses d''aujourd''hui dans le tracker ? Encore ' || (7 - day) || ' jour'
           || case when 7 - day > 1 then 's' else '' end || ' avant votre bilan.' end,
    'challenge_' || to_char(start_date, 'YYYYMMDD') || '_day_' || day
  from due
  on conflict (user_id, dedupe_key) do nothing;
$$;

revoke execute on function public.generate_challenge_reminders() from public, anon, authenticated;
grant execute on function public.generate_challenge_reminders() to service_role;

-- 17 h UTC = 18 h à Libreville : en fin de journée, quand les dépenses sont faites.
select cron.schedule(
  'generate-challenge-reminders-daily',
  '0 17 * * *',
  $$select public.generate_challenge_reminders();$$
);
