-- Gamification V2 — lot 1 : la série et le baobab.
--
-- Objectif : donner envie de noter ses dépenses chaque jour, en récompensant
-- la régularité (jamais les montants).
--
-- 1. app_settings.gamification = {"enabled": false} + RPC get_gamification().
--    Interrupteur général, ouvert par l'administrateur. Les jours suivis sont
--    enregistrés même interrupteur fermé.
-- 2. country_time_zone() / user_local_date() : date locale d'un utilisateur
--    selon profiles.pays (même table que COUNTRY_TIMEZONES côté front, repli
--    Africa/Libreville).
-- 3. engagement_settings : réglages par compte (jeux, rappel, parcours guidé).
-- 4. activity_days : un jour « suivi » par compte et par jour local, alimenté
--    par triggers sur les actions de l'utilisateur (jamais sur les
--    occurrences récurrentes générées, ni sans auth.uid()), et par la RPC
--    declare_no_spend_day(). Une erreur de trigger n'empêche jamais
--    l'enregistrement de l'opération (raise warning).
-- 5. streak_compute() / my_streak() : série, record, total, jours de repos
--    (2 par mois calendaire), 7 derniers jours. Calcul rejoué depuis
--    l'historique : seule source de vérité, aucune opération renvoyée.
-- 6. Notification « tree_stage_<n> » au passage d'une étape du baobab.
-- 7. RPC de réglages et de parcours guidé (mark_tour_seen).
-- 8. Reprise de l'historique (sans notification).
-- 9. export_my_data() : ajoute activity_days et engagement_settings.
--
-- Rollback :
--   update public.app_settings set value = '{"enabled": false}' where key = 'gamification';
--   (masque tout côté application ; pour supprimer complètement :)
--   drop trigger if exists trg_activity_expenses_insert on public.expenses;
--   drop trigger if exists trg_activity_expenses_paid on public.expenses;
--   drop trigger if exists trg_activity_incomes_insert on public.incomes;
--   drop trigger if exists trg_activity_recurring_insert on public.recurring_transactions;
--   drop trigger if exists trg_activity_savings_insert on public.savings_movements;
--   drop trigger if exists trg_activity_goal_contrib_insert on public.goal_contributions;
--   drop function if exists public.activity_from_row();
--   drop function if exists public.activity_from_paid();
--   drop function if exists public.record_activity_day(uuid, text);
--   drop function if exists public.notify_tree_stage(uuid, integer);
--   drop function if exists public.declare_no_spend_day();
--   drop function if exists public.my_streak();
--   drop function if exists public.streak_compute(uuid, date);
--   drop function if exists public.get_my_engagement();
--   drop function if exists public.set_my_engagement(boolean, boolean, integer);
--   drop function if exists public.mark_tour_seen(integer);
--   drop function if exists public.tour_latest_version();
--   drop function if exists public.get_gamification();
--   drop function if exists public.gamification_enabled();
--   drop function if exists public.user_local_date(uuid);
--   drop function if exists public.country_time_zone(text);
--   drop table if exists public.activity_days;
--   drop table if exists public.engagement_settings;
--   delete from public.app_settings where key = 'gamification';
--   puis recréer export_my_data() depuis 20261205102000_admin_activation_export_expiry_reminders.sql.

-- ---------------------------------------------------------------------------
-- 1. Interrupteur général
-- ---------------------------------------------------------------------------

insert into public.app_settings (key, value)
values ('gamification', '{"enabled": false}'::jsonb)
on conflict (key) do nothing;

create or replace function public.gamification_enabled()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select (value ->> 'enabled')::boolean from public.app_settings where key = 'gamification'), false);
$$;

revoke all on function public.gamification_enabled() from public, anon;
grant execute on function public.gamification_enabled() to authenticated;

create or replace function public.get_gamification()
returns table (enabled boolean)
language sql
stable
security definer
set search_path = public
as $$
  select public.gamification_enabled();
$$;

revoke all on function public.get_gamification() from public;
grant execute on function public.get_gamification() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Fuseau de l'utilisateur
-- ---------------------------------------------------------------------------
-- Même correspondance que COUNTRY_TIMEZONES (src/lib/timezones.ts) ; un test
-- Vitest compare les deux listes.

create or replace function public.country_time_zone(p_code text)
returns text
language sql
immutable
set search_path = public
as $$
  select coalesce(
    (select tz from (values
      ('SN', 'Africa/Dakar'),
      ('CI', 'Africa/Abidjan'),
      ('ML', 'Africa/Bamako'),
      ('BF', 'Africa/Ouagadougou'),
      ('BJ', 'Africa/Porto-Novo'),
      ('TG', 'Africa/Lome'),
      ('NE', 'Africa/Niamey'),
      ('GW', 'Africa/Bissau'),
      ('CM', 'Africa/Douala'),
      ('GA', 'Africa/Libreville'),
      ('CG', 'Africa/Brazzaville'),
      ('CD', 'Africa/Kinshasa'),
      ('TD', 'Africa/Ndjamena'),
      ('CF', 'Africa/Bangui'),
      ('GQ', 'Africa/Malabo'),
      ('GN', 'Africa/Conakry'),
      ('MR', 'Africa/Nouakchott'),
      ('MA', 'Africa/Casablanca'),
      ('DZ', 'Africa/Algiers'),
      ('TN', 'Africa/Tunis'),
      ('EG', 'Africa/Cairo'),
      ('NG', 'Africa/Lagos'),
      ('GH', 'Africa/Accra'),
      ('SA', 'Asia/Riyadh'),
      ('AE', 'Asia/Dubai'),
      ('FR', 'Europe/Paris'),
      ('BE', 'Europe/Brussels'),
      ('CH', 'Europe/Zurich'),
      ('CA', 'America/Toronto'),
      ('GB', 'Europe/London'),
      ('US', 'America/New_York'),
      ('ES', 'Europe/Madrid'),
      ('CN', 'Asia/Shanghai')
    ) as m(code, tz) where m.code = p_code),
    'Africa/Libreville'
  );
$$;

revoke all on function public.country_time_zone(text) from public, anon;
grant execute on function public.country_time_zone(text) to authenticated;

create or replace function public.user_local_date(p_user_id uuid)
returns date
language sql
stable
security definer
set search_path = public
as $$
  select (now() at time zone public.country_time_zone(
    (select p.pays from public.profiles p where p.id = p_user_id)
  ))::date;
$$;

revoke all on function public.user_local_date(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Réglages par compte
-- ---------------------------------------------------------------------------

create table if not exists public.engagement_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  reminder_enabled boolean not null default false,
  reminder_hour integer not null default 19 check (reminder_hour between 17 and 21),
  tour_seen_version integer not null default 0 check (tour_seen_version >= 0),
  updated_at timestamptz not null default now()
);

alter table public.engagement_settings enable row level security;

drop policy if exists "engagement_settings_select_own" on public.engagement_settings;
create policy "engagement_settings_select_own" on public.engagement_settings
  for select to authenticated using (auth.uid() = user_id);

revoke all on public.engagement_settings from anon, authenticated;
grant select on public.engagement_settings to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Jours suivis
-- ---------------------------------------------------------------------------

create table if not exists public.activity_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('operation', 'no_spend')),
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.activity_days enable row level security;

drop policy if exists "activity_days_select_own" on public.activity_days;
create policy "activity_days_select_own" on public.activity_days
  for select to authenticated using (auth.uid() = user_id);

revoke all on public.activity_days from anon, authenticated;
grant select on public.activity_days to authenticated;

-- Étapes du baobab (total de jours suivis) : mêmes seuils que src/lib/baobab.ts.
-- Indice 0 = graine (0 jour), 1 = pousse (1), … 7 = baobab majestueux (365).
create or replace function public.notify_tree_stage(p_user_id uuid, p_total integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_thresholds integer[] := array[1, 3, 7, 21, 50, 100, 365];
  v_names text[] := array['Pousse', 'Jeune plant', 'Arbuste', 'Jeune baobab', 'Baobab', 'Grand baobab', 'Baobab majestueux'];
  v_stage integer := array_position(v_thresholds, p_total);
begin
  if v_stage is null or not public.gamification_enabled() then
    return;
  end if;
  insert into public.notifications (user_id, type, title, message, dedupe_key)
  values (
    p_user_id,
    'tree_stage',
    'Votre baobab grandit',
    'Il passe à l''étape « ' || v_names[v_stage] || ' ». Merci pour votre régularité !',
    'tree_stage_' || v_stage
  )
  on conflict (user_id, dedupe_key) do nothing;
end;
$$;

revoke all on function public.notify_tree_stage(uuid, integer) from public, anon, authenticated;

-- Enregistre le jour local de l'utilisateur. N'agit que pour l'utilisateur
-- connecté lui-même (auth.uid() = p_user_id) et si ses jeux sont actifs.
create or replace function public.record_activity_day(p_user_id uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date;
  v_inserted integer;
  v_total integer;
begin
  if auth.uid() is null or auth.uid() is distinct from p_user_id then
    return;
  end if;
  if exists (select 1 from public.engagement_settings s where s.user_id = p_user_id and not s.enabled) then
    return;
  end if;

  v_day := public.user_local_date(p_user_id);

  insert into public.activity_days (user_id, day, kind)
  values (p_user_id, v_day, p_kind)
  on conflict (user_id, day) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted = 0 then
    -- Jour déjà suivi : une opération remplace « rien dépensé ».
    if p_kind = 'operation' then
      update public.activity_days set kind = 'operation'
      where user_id = p_user_id and day = v_day and kind = 'no_spend';
    end if;
    return;
  end if;

  select count(*) into v_total from public.activity_days where user_id = p_user_id;
  perform public.notify_tree_stage(p_user_id, v_total);
end;
$$;

revoke all on function public.record_activity_day(uuid, text) from public, anon, authenticated;

-- Trigger générique d'insertion (dépenses, revenus, récurrences, épargne,
-- contributions). Les occurrences générées (recurring_id non nul) sont
-- ignorées : elles ne sont pas une action de l'utilisateur.
create or replace function public.activity_from_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    if to_jsonb(new) ? 'recurring_id' and (to_jsonb(new) ->> 'recurring_id') is not null then
      return new;
    end if;
    perform public.record_activity_day(new.user_id, 'operation');
  exception when others then
    raise warning 'activity_days (%): %', tg_table_name, sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.activity_from_row() from public, anon, authenticated;

-- Passage d'une dépense à « payée ».
create or replace function public.activity_from_paid()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    perform public.record_activity_day(new.user_id, 'operation');
  exception when others then
    raise warning 'activity_days (paid): %', sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.activity_from_paid() from public, anon, authenticated;

drop trigger if exists trg_activity_expenses_insert on public.expenses;
create trigger trg_activity_expenses_insert
  after insert on public.expenses
  for each row when (new.recurring_id is null)
  execute function public.activity_from_row();

drop trigger if exists trg_activity_expenses_paid on public.expenses;
create trigger trg_activity_expenses_paid
  after update of statut on public.expenses
  for each row when (new.statut = 'paye' and old.statut is distinct from 'paye')
  execute function public.activity_from_paid();

drop trigger if exists trg_activity_incomes_insert on public.incomes;
create trigger trg_activity_incomes_insert
  after insert on public.incomes
  for each row when (new.recurring_id is null)
  execute function public.activity_from_row();

drop trigger if exists trg_activity_recurring_insert on public.recurring_transactions;
create trigger trg_activity_recurring_insert
  after insert on public.recurring_transactions
  for each row execute function public.activity_from_row();

drop trigger if exists trg_activity_savings_insert on public.savings_movements;
create trigger trg_activity_savings_insert
  after insert on public.savings_movements
  for each row execute function public.activity_from_row();

drop trigger if exists trg_activity_goal_contrib_insert on public.goal_contributions;
create trigger trg_activity_goal_contrib_insert
  after insert on public.goal_contributions
  for each row execute function public.activity_from_row();

-- ---------------------------------------------------------------------------
-- 5. Calcul de la série
-- ---------------------------------------------------------------------------
-- Règles (cf. src/lib/gamesGuide.ts, REST_DAYS_PER_MONTH = 2) :
--   * la série compte les jours suivis ; aujourd'hui non rempli ne casse rien ;
--   * une absence est couverte seulement si tous ses jours le sont, chacun
--     imputé à son mois calendaire (2 jours de repos par mois) ; sinon aucun
--     jour de repos n'est consommé et la série repart ;
--   * les jours de repos utilisés restent décomptés du mois.
-- Fonction interne (date « aujourd'hui » en paramètre, pour les tests).

create or replace function public.streak_compute(p_user_id uuid, p_today date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c_rest_per_month constant integer := 2;
  v_used jsonb := '{}'::jsonb;      -- mois 'AAAA-MM' -> jours de repos utilisés
  v_covered date[] := '{}';         -- jours couverts par un repos
  v_prev date;
  v_day date;
  v_current integer := 0;
  v_best integer := 0;
  v_total integer := 0;
  v_today_done boolean := false;
  v_gap_start date;
  v_gap_end date;
  v_need jsonb;
  v_ok boolean;
  v_key text;
  g date;
  v_last7 jsonb := '[]'::jsonb;
  v_state text;
begin
  for v_day in
    select a.day from public.activity_days a
    where a.user_id = p_user_id and a.day <= p_today
    order by a.day
  loop
    v_total := v_total + 1;
    if v_prev is null or v_day = v_prev + 1 then
      v_current := v_current + 1;
    else
      v_gap_start := v_prev + 1;
      v_gap_end := v_day - 1;
      -- Besoin par mois de l'absence.
      v_need := '{}'::jsonb;
      for g in select generate_series(v_gap_start, v_gap_end, interval '1 day')::date loop
        v_key := to_char(g, 'YYYY-MM');
        v_need := jsonb_set(v_need, array[v_key], to_jsonb(coalesce((v_need ->> v_key)::integer, 0) + 1));
      end loop;
      v_ok := true;
      for v_key in select jsonb_object_keys(v_need) loop
        if coalesce((v_used ->> v_key)::integer, 0) + (v_need ->> v_key)::integer > c_rest_per_month then
          v_ok := false;
        end if;
      end loop;
      if v_ok then
        for v_key in select jsonb_object_keys(v_need) loop
          v_used := jsonb_set(v_used, array[v_key],
            to_jsonb(coalesce((v_used ->> v_key)::integer, 0) + (v_need ->> v_key)::integer));
        end loop;
        for g in select generate_series(v_gap_start, v_gap_end, interval '1 day')::date loop
          v_covered := v_covered || g;
        end loop;
        v_current := v_current + 1;
      else
        v_current := 1;
      end if;
    end if;
    v_best := greatest(v_best, v_current);
    v_prev := v_day;
  end loop;

  v_today_done := v_prev = p_today;

  -- Absence en cours (jusqu'à hier ; aujourd'hui ne casse rien).
  if v_prev is not null and v_prev < p_today - 1 then
    v_gap_start := v_prev + 1;
    v_gap_end := p_today - 1;
    v_need := '{}'::jsonb;
    for g in select generate_series(v_gap_start, v_gap_end, interval '1 day')::date loop
      v_key := to_char(g, 'YYYY-MM');
      v_need := jsonb_set(v_need, array[v_key], to_jsonb(coalesce((v_need ->> v_key)::integer, 0) + 1));
    end loop;
    v_ok := true;
    for v_key in select jsonb_object_keys(v_need) loop
      if coalesce((v_used ->> v_key)::integer, 0) + (v_need ->> v_key)::integer > c_rest_per_month then
        v_ok := false;
      end if;
    end loop;
    if v_ok then
      for v_key in select jsonb_object_keys(v_need) loop
        v_used := jsonb_set(v_used, array[v_key],
          to_jsonb(coalesce((v_used ->> v_key)::integer, 0) + (v_need ->> v_key)::integer));
      end loop;
      for g in select generate_series(v_gap_start, v_gap_end, interval '1 day')::date loop
        v_covered := v_covered || g;
      end loop;
    else
      v_current := 0;
    end if;
  end if;

  for g in select generate_series(p_today - 6, p_today, interval '1 day')::date loop
    if exists (select 1 from public.activity_days a where a.user_id = p_user_id and a.day = g) then
      v_state := 'suivi';
    elsif g = p_today then
      v_state := 'aujourdhui';
    elsif g = any(v_covered) then
      v_state := 'repos';
    else
      v_state := 'vide';
    end if;
    v_last7 := v_last7 || jsonb_build_object('day', g, 'state', v_state);
  end loop;

  return jsonb_build_object(
    'today', p_today,
    'current', v_current,
    'best', v_best,
    'total_days', v_total,
    'today_done', coalesce(v_today_done, false),
    'rest_days_left', c_rest_per_month - coalesce((v_used ->> to_char(p_today, 'YYYY-MM'))::integer, 0),
    'last_7', v_last7
  );
end;
$$;

revoke all on function public.streak_compute(uuid, date) from public, anon, authenticated;

create or replace function public.my_streak()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Non authentifié.' using errcode = '42501';
  end if;
  return public.streak_compute(auth.uid(), public.user_local_date(auth.uid()));
end;
$$;

revoke all on function public.my_streak() from public, anon;
grant execute on function public.my_streak() to authenticated;

-- « Rien dépensé aujourd'hui » : aujourd'hui seulement, sans paramètre.
create or replace function public.declare_no_spend_day()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Non authentifié.' using errcode = '42501';
  end if;
  perform public.record_activity_day(auth.uid(), 'no_spend');
  return public.streak_compute(auth.uid(), public.user_local_date(auth.uid()));
end;
$$;

revoke all on function public.declare_no_spend_day() from public, anon;
grant execute on function public.declare_no_spend_day() to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Réglages et parcours guidé
-- ---------------------------------------------------------------------------

-- Dernière version du parcours guidé connue du serveur (lot 1 = 1).
create or replace function public.tour_latest_version()
returns integer
language sql
immutable
set search_path = public
as $$ select 1 $$;

revoke all on function public.tour_latest_version() from public, anon, authenticated;

create or replace function public.get_my_engagement()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row public.engagement_settings;
begin
  if auth.uid() is null then
    raise exception 'Non authentifié.' using errcode = '42501';
  end if;
  select * into v_row from public.engagement_settings where user_id = auth.uid();
  return jsonb_build_object(
    'gamification_enabled', public.gamification_enabled(),
    'enabled', coalesce(v_row.enabled, true),
    'reminder_enabled', coalesce(v_row.reminder_enabled, false),
    'reminder_hour', coalesce(v_row.reminder_hour, 19),
    'tour_seen_version', coalesce(v_row.tour_seen_version, 0),
    'tour_latest_version', public.tour_latest_version()
  );
end;
$$;

revoke all on function public.get_my_engagement() from public, anon;
grant execute on function public.get_my_engagement() to authenticated;

create or replace function public.set_my_engagement(
  p_enabled boolean default null,
  p_reminder_enabled boolean default null,
  p_reminder_hour integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Non authentifié.' using errcode = '42501';
  end if;
  if p_reminder_hour is not null and p_reminder_hour not between 17 and 21 then
    raise exception 'L''heure du rappel doit être comprise entre 17 h et 21 h.' using errcode = '22023';
  end if;
  insert into public.engagement_settings (user_id, enabled, reminder_enabled, reminder_hour)
  values (auth.uid(), coalesce(p_enabled, true), coalesce(p_reminder_enabled, false), coalesce(p_reminder_hour, 19))
  on conflict (user_id) do update set
    enabled = coalesce(p_enabled, engagement_settings.enabled),
    reminder_enabled = coalesce(p_reminder_enabled, engagement_settings.reminder_enabled),
    reminder_hour = coalesce(p_reminder_hour, engagement_settings.reminder_hour),
    updated_at = now();
  return public.get_my_engagement();
end;
$$;

revoke all on function public.set_my_engagement(boolean, boolean, integer) from public, anon;
grant execute on function public.set_my_engagement(boolean, boolean, integer) to authenticated;

-- N'accepte qu'une valeur entre la version déjà vue et la dernière version
-- connue du serveur (jamais de retour en arrière ni de valeur future).
create or replace function public.mark_tour_seen(p_version integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current integer;
begin
  if auth.uid() is null then
    raise exception 'Non authentifié.' using errcode = '42501';
  end if;
  select tour_seen_version into v_current from public.engagement_settings where user_id = auth.uid();
  v_current := coalesce(v_current, 0);
  if p_version is null or p_version < v_current or p_version > public.tour_latest_version() then
    raise exception 'Version du parcours invalide.' using errcode = '22023';
  end if;
  insert into public.engagement_settings (user_id, tour_seen_version)
  values (auth.uid(), p_version)
  on conflict (user_id) do update set tour_seen_version = excluded.tour_seen_version, updated_at = now();
  return public.get_my_engagement();
end;
$$;

revoke all on function public.mark_tour_seen(integer) from public, anon;
grant execute on function public.mark_tour_seen(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Reprise de l'historique (aucune notification)
-- ---------------------------------------------------------------------------

insert into public.activity_days (user_id, day, kind)
select src.user_id, src.day, 'operation'
from (
  select e.user_id, (e.created_at at time zone public.country_time_zone(p.pays))::date as day
  from public.expenses e
  left join public.profiles p on p.id = e.user_id
  where e.recurring_id is null
  union
  select i.user_id, (i.created_at at time zone public.country_time_zone(p.pays))::date
  from public.incomes i
  left join public.profiles p on p.id = i.user_id
  where i.recurring_id is null
) src
on conflict (user_id, day) do nothing;

-- ---------------------------------------------------------------------------
-- 9. Export des données
-- ---------------------------------------------------------------------------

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
    'engagement_settings', (select to_jsonb(t) - 'user_id' from public.engagement_settings t where t.user_id = v_uid)
  );
end;
$$;

revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
