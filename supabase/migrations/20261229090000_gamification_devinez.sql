-- Gamification V2 — lot 2 : « Devinez votre semaine ».
--
-- Objectif : faire estimer à l'utilisateur ce qu'il a dépensé cette semaine
-- (dans une catégorie, ou au total), puis lui montrer le vrai montant. Le but
-- est la prise de conscience : le libellé juge l'estimation, jamais la dépense.
--
-- 1. weekly_guesses : une question par compte et par semaine (lundi-dimanche).
--    La catégorie est figée à la création ; le montant réel n'est calculé et
--    enregistré qu'au moment de la réponse : la table ne le contient donc pas
--    avant (lecture directe comprise).
-- 2. weekly_guess_window_at() : ouvert du dimanche 18 h au mardi 23 h 59,
--    heure locale (profiles.pays → country_time_zone).
-- 3. Dépenses retenues : payées pendant la semaine (date_paiement, même
--    convention que expense_category_summary), non supprimées, hors
--    récurrentes. Il en faut au moins 3.
-- 4. get_weekly_guess() / submit_weekly_guess(p_amount) : seules entrées.
-- 5. tour_latest_version() passe à 2 (nouvelle étape du parcours guidé).
-- 6. export_my_data() : ajoute weekly_guesses.
--
-- Rollback :
--   drop function if exists public.submit_weekly_guess(numeric);
--   drop function if exists public.get_weekly_guess();
--   drop function if exists public.weekly_guess_state(uuid, timestamptz);
--   drop function if exists public.weekly_guess_submit_at(uuid, numeric, timestamptz);
--   drop function if exists public.weekly_guess_pick(uuid, date);
--   drop function if exists public.weekly_guess_actual(uuid, date, uuid);
--   drop function if exists public.weekly_guess_window_at(uuid, timestamptz);
--   drop function if exists public.weekly_guess_label(numeric, numeric);
--   drop function if exists public.games_active_for(uuid);
--   drop table if exists public.weekly_guesses;
--   create or replace function public.tour_latest_version() returns integer language sql immutable set search_path = public as $$ select 1 $$;
--   puis recréer export_my_data() depuis 20261228090000_gamification_serie_baobab.sql.

create table if not exists public.weekly_guesses (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  category_id uuid references public.categories(id) on delete set null,
  category_name text,
  guess numeric check (guess is null or guess >= 0),
  actual numeric,
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, week_start),
  check (extract(isodow from week_start) = 1)
);

alter table public.weekly_guesses enable row level security;
drop policy if exists weekly_guesses_select_own on public.weekly_guesses;
create policy weekly_guesses_select_own on public.weekly_guesses
  for select to authenticated using (user_id = auth.uid());
revoke all on public.weekly_guesses from public, anon, authenticated;
grant select on public.weekly_guesses to authenticated;

-- Jeux actifs pour ce compte : interrupteur général ET réglage du compte.
create or replace function public.games_active_for(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.gamification_enabled()
     and coalesce((select s.enabled from public.engagement_settings s where s.user_id = p_user_id), true);
$$;
revoke all on function public.games_active_for(uuid) from public, anon, authenticated;

-- Libellé de l'écart |estimation - réel| / réel (mêmes seuils que src/lib/weeklyGuess.ts).
create or replace function public.weekly_guess_label(p_guess numeric, p_actual numeric)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when p_actual is null or p_guess is null then null
    when p_actual = 0 then case when p_guess = 0 then 'En plein dans le mille !' else 'Surprise !' end
    when abs(p_guess - p_actual) / p_actual <= 0.10 then 'En plein dans le mille !'
    when abs(p_guess - p_actual) / p_actual <= 0.25 then 'Tout près !'
    when abs(p_guess - p_actual) / p_actual <= 0.50 then 'Pas loin.'
    else 'Surprise !'
  end;
$$;
revoke all on function public.weekly_guess_label(numeric, numeric) from public, anon;
grant execute on function public.weekly_guess_label(numeric, numeric) to authenticated;

-- Fenêtre de jeu à l'instant p_now, heure locale de l'utilisateur :
-- dimanche 18 h → mardi 23 h 59 ; la semaine jouée est celle qui finit ce dimanche.
create or replace function public.weekly_guess_window_at(p_user_id uuid, p_now timestamptz)
returns table (week_start date, is_open boolean, opens_on date)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_local timestamp := p_now at time zone public.country_time_zone((select p.pays from public.profiles p where p.id = p_user_id));
  v_day date := v_local::date;
  v_dow integer := extract(isodow from v_local)::integer;
  v_monday date := v_day - (v_dow - 1);
begin
  if v_dow = 7 and v_local::time >= time '18:00' then
    return query select v_monday, true, v_day;
  elsif v_dow in (1, 2) then
    return query select v_monday - 7, true, v_monday - 1;
  else
    return query select v_monday, false, v_monday + 6;
  end if;
end;
$$;
revoke all on function public.weekly_guess_window_at(uuid, timestamptz) from public, anon, authenticated;

-- Montant réel : dépenses payées de la semaine, non supprimées, hors récurrentes.
-- p_category_id nul : total de la semaine.
create or replace function public.weekly_guess_actual(p_user_id uuid, p_week_start date, p_category_id uuid)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(e.montant), 0)::numeric
  from public.expenses e
  where e.user_id = p_user_id and e.deleted_at is null and e.statut = 'paye' and e.recurring_id is null
    and e.date_paiement::date >= p_week_start and e.date_paiement::date <= p_week_start + 6
    and (p_category_id is null or e.category_id = p_category_id);
$$;
revoke all on function public.weekly_guess_actual(uuid, date, uuid) from public, anon, authenticated;

-- Choix de la question : null si moins de 3 dépenses retenues ; sinon la
-- catégorie au plus gros total parmi celles ayant au moins 2 dépenses, en
-- évitant celle de la semaine précédente si une autre convient ; à défaut,
-- le total de la semaine (kind = 'total').
create or replace function public.weekly_guess_pick(p_user_id uuid, p_week_start date)
returns table (kind text, category_id uuid, category_name text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_count integer;
  v_previous uuid;
  v_pick uuid;
begin
  select count(*) into v_count
  from public.expenses e
  where e.user_id = p_user_id and e.deleted_at is null and e.statut = 'paye' and e.recurring_id is null
    and e.date_paiement::date >= p_week_start and e.date_paiement::date <= p_week_start + 6;
  if v_count < 3 then
    return;
  end if;

  select w.category_id into v_previous
  from public.weekly_guesses w where w.user_id = p_user_id and w.week_start = p_week_start - 7;

  select c.category_id into v_pick
  from (
    select e.category_id, sum(e.montant) as total, count(*) as n
    from public.expenses e
    where e.user_id = p_user_id and e.deleted_at is null and e.statut = 'paye' and e.recurring_id is null
      and e.category_id is not null
      and e.date_paiement::date >= p_week_start and e.date_paiement::date <= p_week_start + 6
    group by e.category_id
    having count(*) >= 2
  ) c
  order by (c.category_id is not distinct from v_previous), c.total desc, c.category_id
  limit 1;

  if v_pick is null then
    return query select 'total'::text, null::uuid, null::text;
  else
    return query select 'category'::text, v_pick, (select k.nom from public.categories k where k.id = v_pick);
  end if;
end;
$$;
revoke all on function public.weekly_guess_pick(uuid, date) from public, anon, authenticated;

-- État du jeu à l'instant p_now (crée la question au premier affichage).
-- Ne renvoie JAMAIS le montant réel avant la réponse.
create or replace function public.weekly_guess_state(p_user_id uuid, p_now timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  w record;
  v_row public.weekly_guesses;
  v_pick record;
  v_last jsonb;
begin
  if not public.games_active_for(p_user_id) then
    return jsonb_build_object('status', 'disabled');
  end if;

  select jsonb_build_object('week_start', g.week_start, 'category_name', g.category_name, 'guess', g.guess,
           'actual', g.actual, 'label', public.weekly_guess_label(g.guess, g.actual))
    into v_last
  from public.weekly_guesses g
  where g.user_id = p_user_id and g.answered_at is not null
  order by g.week_start desc limit 1;

  select * into w from public.weekly_guess_window_at(p_user_id, p_now);
  if not w.is_open then
    return jsonb_build_object('status', 'closed', 'opens_on', w.opens_on, 'last_result', v_last);
  end if;

  select * into v_row from public.weekly_guesses g where g.user_id = p_user_id and g.week_start = w.week_start;
  if found and v_row.answered_at is not null then
    return jsonb_build_object('status', 'answered', 'week_start', v_row.week_start, 'kind',
      case when v_row.category_name is null then 'total' else 'category' end,
      'category_name', v_row.category_name, 'guess', v_row.guess, 'actual', v_row.actual,
      'label', public.weekly_guess_label(v_row.guess, v_row.actual));
  end if;

  if not found then
    select * into v_pick from public.weekly_guess_pick(p_user_id, w.week_start);
    if v_pick.kind is null then
      return jsonb_build_object('status', 'not_enough', 'last_result', v_last);
    end if;
    insert into public.weekly_guesses (user_id, week_start, category_id, category_name)
    values (p_user_id, w.week_start, v_pick.category_id, v_pick.category_name)
    on conflict on constraint weekly_guesses_pkey do nothing
    returning * into v_row;
    if v_row.user_id is null then
      select * into v_row from public.weekly_guesses g where g.user_id = p_user_id and g.week_start = w.week_start;
    end if;
  end if;

  return jsonb_build_object('status', 'question', 'week_start', v_row.week_start,
    'kind', case when v_row.category_name is null then 'total' else 'category' end,
    'category_name', v_row.category_name);
end;
$$;
revoke all on function public.weekly_guess_state(uuid, timestamptz) from public, anon, authenticated;

-- Réponse : semaine fixée par le serveur, une seule fois, pendant la période.
create or replace function public.weekly_guess_submit_at(p_user_id uuid, p_amount numeric, p_now timestamptz)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  w record;
  v_state jsonb;
  v_row public.weekly_guesses;
  v_actual numeric;
begin
  if p_amount is null or p_amount < 0 or p_amount > 1000000000000 then
    raise exception 'Montant invalide.' using errcode = '22023';
  end if;
  if not public.games_active_for(p_user_id) then
    raise exception 'Les jeux sont désactivés.' using errcode = '42501';
  end if;
  select * into w from public.weekly_guess_window_at(p_user_id, p_now);
  if not w.is_open then
    raise exception 'Le jeu de la semaine est fermé.' using errcode = '22023';
  end if;

  -- Crée la question si elle n'a pas encore été affichée.
  v_state := public.weekly_guess_state(p_user_id, p_now);
  if v_state ->> 'status' = 'answered' then
    raise exception 'Vous avez déjà répondu cette semaine.' using errcode = '23505';
  elsif v_state ->> 'status' <> 'question' then
    raise exception 'Pas de question cette semaine.' using errcode = '22023';
  end if;

  select * into v_row from public.weekly_guesses g
  where g.user_id = p_user_id and g.week_start = w.week_start for update;
  if v_row.answered_at is not null then
    raise exception 'Vous avez déjà répondu cette semaine.' using errcode = '23505';
  end if;

  v_actual := public.weekly_guess_actual(p_user_id, w.week_start,
    case when v_row.category_name is null then null else v_row.category_id end);

  update public.weekly_guesses g
     set guess = round(p_amount, 2), actual = v_actual, answered_at = now()
   where g.user_id = p_user_id and g.week_start = w.week_start
  returning * into v_row;

  return jsonb_build_object('status', 'answered', 'week_start', v_row.week_start,
    'kind', case when v_row.category_name is null then 'total' else 'category' end,
    'category_name', v_row.category_name, 'guess', v_row.guess, 'actual', v_row.actual,
    'label', public.weekly_guess_label(v_row.guess, v_row.actual));
end;
$$;
revoke all on function public.weekly_guess_submit_at(uuid, numeric, timestamptz) from public, anon, authenticated;

create or replace function public.get_weekly_guess()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Non authentifié.' using errcode = '42501';
  end if;
  return public.weekly_guess_state(auth.uid(), now());
end;
$$;
revoke all on function public.get_weekly_guess() from public, anon;
grant execute on function public.get_weekly_guess() to authenticated;

create or replace function public.submit_weekly_guess(p_amount numeric)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Non authentifié.' using errcode = '42501';
  end if;
  return public.weekly_guess_submit_at(auth.uid(), p_amount, now());
end;
$$;
revoke all on function public.submit_weekly_guess(numeric) from public, anon;
grant execute on function public.submit_weekly_guess(numeric) to authenticated;

-- Parcours guidé : nouvelle étape « Devinez votre semaine ».
create or replace function public.tour_latest_version()
returns integer
language sql
immutable
set search_path = public
as $$ select 2 $$;
revoke all on function public.tour_latest_version() from public, anon, authenticated;

-- Export RGPD : repart de la version du lot 1, ajoute weekly_guesses.
create or replace function public.export_my_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Non authentifié.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at)
                from auth.users u where u.id = v_uid),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'categories', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.categories t where t.user_id = v_uid), '[]'::jsonb),
    'incomes', coalesce((select jsonb_agg(to_jsonb(t) order by t.date) from public.incomes t where t.user_id = v_uid), '[]'::jsonb),
    'expenses', coalesce((select jsonb_agg(to_jsonb(t) order by t.date_echeance) from public.expenses t where t.user_id = v_uid), '[]'::jsonb),
    'goals', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.goals t where t.user_id = v_uid), '[]'::jsonb),
    'goal_contributions', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.goal_contributions t where t.user_id = v_uid), '[]'::jsonb),
    'savings_accounts', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.savings_accounts t where t.user_id = v_uid), '[]'::jsonb),
    'savings_movements', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.savings_movements t where t.user_id = v_uid), '[]'::jsonb),
    'ai_messages', coalesce((select jsonb_agg(jsonb_build_object('role', t.role, 'content', t.content, 'created_at', t.created_at) order by t.created_at) from public.ai_messages t where t.user_id = v_uid), '[]'::jsonb),
    'notifications', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.notifications t where t.user_id = v_uid), '[]'::jsonb),
    'upgrade_requests', coalesce((select jsonb_agg(to_jsonb(t) - 'processed_by' order by t.created_at) from public.upgrade_requests t where t.user_id = v_uid), '[]'::jsonb),
    'activity_days', coalesce((select jsonb_agg(jsonb_build_object('day', t.day, 'kind', t.kind, 'created_at', t.created_at) order by t.day) from public.activity_days t where t.user_id = v_uid), '[]'::jsonb),
    'engagement_settings', (select to_jsonb(t) - 'user_id' from public.engagement_settings t where t.user_id = v_uid),
    'weekly_guesses', coalesce((select jsonb_agg(to_jsonb(t) - 'user_id' order by t.week_start) from public.weekly_guesses t where t.user_id = v_uid), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
