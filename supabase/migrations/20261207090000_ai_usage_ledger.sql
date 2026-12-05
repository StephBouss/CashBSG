-- Grille v2 — Phase 2 : quotas IA sécurisés et maîtrise des coûts DeepSeek.
--
-- 1) ai_usage : journal d'usage IA infalsifiable. Une ligne par appel au
--    fournisseur (question, bilan mensuel, plus tard bilan de couple), avec
--    les tokens renvoyés par l'API et le coût calculé. Le client peut LIRE
--    ses lignes, jamais en écrire : seule la fonction Edge ai-advisor
--    (service_role) passe par reserve/complete/release ci-dessous.
--    Les quotas mensuel ET journalier sont comptés ici, plus jamais sur
--    ai_messages ni sur ai_quota_usage.
--
--    Réservation avant l'appel : reserve_ai_usage() pose un verrou consultatif
--    par utilisateur, vérifie les deux plafonds du plan effectif (plan_catalog)
--    et insère une ligne « reserved » qui compte déjà dans le quota — deux
--    requêtes simultanées ne peuvent donc pas dépasser la limite. Après la
--    réponse, complete_ai_usage() y inscrit tokens et coût ; en cas d'échec du
--    fournisseur, release_ai_usage() supprime la réservation (la question
--    n'est pas décomptée). Un trigger rend toute ligne terminée immuable.
--
--    Jours et mois comptés en heure d'Afrique centrale (Africa/Libreville,
--    UTC+1), fuseau des pays de la zone FCFA visés.
--
-- 2) ai_monthly_reviews : « Bilan Iwadu » mensuel, un par utilisateur et par
--    mois analysé, tous plans. Il est compté dans ai_usage avec
--    kind = 'monthly_review', HORS quota de questions. La colonne `kind`
--    accueillera le bilan du défi 7 jours (Phase 4).
--
-- 3) ai_usage_status() : compteurs affichés par l'interface (questions du
--    mois / du jour et plafonds), lus depuis le même journal.
--
-- 4) Reprise de l'historique : chaque message utilisateur déjà envoyé devient
--    une ligne ai_usage « question » terminée (coût inconnu = 0), pour que le
--    passage au nouveau journal ne remette pas les compteurs du mois à zéro.
--
-- ai_quota_usage / consume_ai_quota() / refund_ai_quota() ne sont plus
-- utilisés par le code ; ils restent en place le temps du redéploiement de
-- ai-advisor et seront supprimés dans une migration de nettoyage.
--
-- Rollback :
--   drop function if exists public.ai_usage_status();
--   drop function if exists public.release_ai_usage(bigint);
--   drop function if exists public.complete_ai_usage(bigint, text, integer, integer, integer, numeric);
--   drop function if exists public.reserve_ai_usage(uuid, text);
--   drop function if exists public.effective_plan_for(uuid);
--   drop table if exists public.ai_monthly_reviews;
--   drop table if exists public.ai_usage;
--   drop function if exists public.ai_usage_guard();
--   (puis redéployer la version précédente de ai-advisor)

-- ---------------------------------------------------------------------------
-- 1) Journal ai_usage
-- ---------------------------------------------------------------------------
create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Foyer Duo (Phase 3). Pas encore de clé étrangère : la table households
  -- n'existe pas encore.
  household_id uuid,
  kind text not null check (kind in ('question', 'monthly_review', 'couple_review')),
  status text not null default 'reserved' check (status in ('reserved', 'completed')),
  model text,
  prompt_tokens integer not null default 0 check (prompt_tokens >= 0),
  completion_tokens integer not null default 0 check (completion_tokens >= 0),
  cached_tokens integer not null default 0 check (cached_tokens >= 0),
  cost_usd numeric(12, 6) not null default 0 check (cost_usd >= 0),
  created_at timestamptz not null default now()
);

create index if not exists ai_usage_user_kind_created_idx
  on public.ai_usage (user_id, kind, created_at desc);
create index if not exists ai_usage_created_idx on public.ai_usage (created_at);

alter table public.ai_usage enable row level security;

drop policy if exists "ai_usage_select_own" on public.ai_usage;
create policy "ai_usage_select_own" on public.ai_usage
  for select to authenticated using (auth.uid() = user_id);

-- Aucune policy d'écriture, et retrait explicite des droits : même une
-- policy ajoutée par erreur plus tard ne rouvrirait pas l'écriture client.
revoke insert, update, delete, truncate on public.ai_usage from public, anon, authenticated;

-- Append-only : une ligne terminée ne change plus et ne disparaît plus ;
-- seule une réservation peut être complétée (une fois) ou annulée.
-- Exception : la suppression du compte (cascade depuis auth.users, droit à
-- l'effacement, fonction delete-account) emporte ses lignes. Pendant la
-- cascade, la ligne auth.users est déjà supprimée et n'est plus visible.
-- security definer : lecture de auth.users quel que soit l'appelant.
create or replace function public.ai_usage_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from auth.users u where u.id = old.user_id) then
      return old;
    end if;
    if old.status <> 'reserved' then
      raise exception 'ai_usage est en ajout seul : ligne terminée non supprimable';
    end if;
    return old;
  end if;

  if old.status <> 'reserved' or new.status <> 'completed'
     or new.user_id <> old.user_id or new.kind <> old.kind
     or new.created_at <> old.created_at
     or new.household_id is distinct from old.household_id then
    raise exception 'ai_usage est en ajout seul : seule une réservation peut être complétée';
  end if;
  return new;
end;
$$;

drop trigger if exists ai_usage_append_only on public.ai_usage;
create trigger ai_usage_append_only
  before update or delete on public.ai_usage
  for each row execute function public.ai_usage_guard();

-- ---------------------------------------------------------------------------
-- 2) Plan effectif d'un utilisateur donné (service_role uniquement)
-- ---------------------------------------------------------------------------
-- Même règle que effective_plan() (P0.9) mais pour un uid passé en
-- paramètre : la fonction Edge agit avec la clé service_role, sans auth.uid().
create or replace function public.effective_plan_for(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select case
      when p.plan <> 'free' and (p.plan_expires_at is null or p.plan_expires_at <= now()) then 'free'
      else p.plan
    end
    from public.profiles p
    where p.id = p_user_id
  ), 'free');
$$;

revoke execute on function public.effective_plan_for(uuid) from public, anon, authenticated;
grant execute on function public.effective_plan_for(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 3) Réservation / finalisation / annulation (service_role uniquement)
-- ---------------------------------------------------------------------------
-- allowed = false → reason vaut 'month' ou 'day' (plafond atteint) ; aucune
-- ligne n'est alors insérée. Un plafond NULL au catalogue = illimité.
create or replace function public.reserve_ai_usage(p_user_id uuid, p_kind text)
returns table (
  allowed boolean,
  reason text,
  usage_id bigint,
  plan text,
  month_used integer,
  month_limit integer,
  day_used integer,
  day_limit integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tz constant text := 'Africa/Libreville';
  v_month_start timestamptz := date_trunc('month', now() at time zone v_tz) at time zone v_tz;
  v_day_start timestamptz := date_trunc('day', now() at time zone v_tz) at time zone v_tz;
  v_plan text;
  v_month_limit integer;
  v_day_limit integer;
  v_month_used integer := 0;
  v_day_used integer := 0;
  v_id bigint;
begin
  if p_kind not in ('question', 'monthly_review', 'couple_review') then
    raise exception 'kind IA inconnu : %', p_kind;
  end if;

  -- Sérialise les réservations d'un même utilisateur (fin de transaction =
  -- fin d'appel de la fonction RPC).
  perform pg_advisory_xact_lock(hashtextextended('ai_usage:' || p_user_id::text, 0));

  v_plan := public.effective_plan_for(p_user_id);
  select c.ai_quota, c.ai_daily_limit into v_month_limit, v_day_limit
  from public.plan_catalog c where c.plan = v_plan;

  select
    count(*) filter (where u.created_at >= v_month_start),
    count(*) filter (where u.created_at >= v_day_start)
  into v_month_used, v_day_used
  from public.ai_usage u
  where u.user_id = p_user_id
    and u.kind = 'question'
    and u.created_at >= least(v_month_start, v_day_start);

  -- Les bilans (mensuel, couple) ne consomment pas le quota de questions.
  if p_kind = 'question' then
    if v_month_limit is not null and v_month_used >= v_month_limit then
      return query select false, 'month'::text, null::bigint, v_plan, v_month_used, v_month_limit, v_day_used, v_day_limit;
      return;
    end if;
    if v_day_limit is not null and v_day_used >= v_day_limit then
      return query select false, 'day'::text, null::bigint, v_plan, v_month_used, v_month_limit, v_day_used, v_day_limit;
      return;
    end if;
  end if;

  insert into public.ai_usage (user_id, kind, status)
  values (p_user_id, p_kind, 'reserved')
  returning id into v_id;

  if p_kind = 'question' then
    v_month_used := v_month_used + 1;
    v_day_used := v_day_used + 1;
  end if;

  return query select true, null::text, v_id, v_plan, v_month_used, v_month_limit, v_day_used, v_day_limit;
end;
$$;

create or replace function public.complete_ai_usage(
  p_usage_id bigint,
  p_model text,
  p_prompt_tokens integer,
  p_completion_tokens integer,
  p_cached_tokens integer,
  p_cost_usd numeric
)
returns void
language sql
security definer
set search_path = public
as $$
  update public.ai_usage
  set status = 'completed',
      model = p_model,
      prompt_tokens = greatest(coalesce(p_prompt_tokens, 0), 0),
      completion_tokens = greatest(coalesce(p_completion_tokens, 0), 0),
      cached_tokens = greatest(coalesce(p_cached_tokens, 0), 0),
      cost_usd = greatest(coalesce(p_cost_usd, 0), 0)
  where id = p_usage_id and status = 'reserved';
$$;

create or replace function public.release_ai_usage(p_usage_id bigint)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.ai_usage where id = p_usage_id and status = 'reserved';
$$;

revoke execute on function public.reserve_ai_usage(uuid, text) from public, anon, authenticated;
revoke execute on function public.complete_ai_usage(bigint, text, integer, integer, integer, numeric) from public, anon, authenticated;
revoke execute on function public.release_ai_usage(bigint) from public, anon, authenticated;
grant execute on function public.reserve_ai_usage(uuid, text) to service_role;
grant execute on function public.complete_ai_usage(bigint, text, integer, integer, integer, numeric) to service_role;
grant execute on function public.release_ai_usage(bigint) to service_role;

-- ---------------------------------------------------------------------------
-- 4) Compteurs pour l'interface
-- ---------------------------------------------------------------------------
create or replace function public.ai_usage_status()
returns table (month_used integer, month_limit integer, day_used integer, day_limit integer)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tz constant text := 'Africa/Libreville';
  v_month_start timestamptz := date_trunc('month', now() at time zone v_tz) at time zone v_tz;
  v_day_start timestamptz := date_trunc('day', now() at time zone v_tz) at time zone v_tz;
  v_plan text := public.effective_plan_for(auth.uid());
begin
  if auth.uid() is null then
    return;
  end if;
  return query
  select
    (count(*) filter (where u.created_at >= v_month_start))::integer,
    (select c.ai_quota from public.plan_catalog c where c.plan = v_plan),
    (count(*) filter (where u.created_at >= v_day_start))::integer,
    (select c.ai_daily_limit from public.plan_catalog c where c.plan = v_plan)
  from public.ai_usage u
  where u.user_id = auth.uid()
    and u.kind = 'question'
    and u.created_at >= least(v_month_start, v_day_start);
end;
$$;

revoke execute on function public.ai_usage_status() from public, anon;
grant execute on function public.ai_usage_status() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5) Bilan Iwadu mensuel
-- ---------------------------------------------------------------------------
create table if not exists public.ai_monthly_reviews (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  -- 'monthly' = bilan du mois ; 'challenge' = bilan du défi 7 jours (Phase 4).
  kind text not null default 'monthly' check (kind in ('monthly', 'challenge')),
  -- Premier jour de la période analysée.
  period_start date not null,
  status text not null default 'pending' check (status in ('pending', 'ready')),
  content text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind, period_start)
);

alter table public.ai_monthly_reviews enable row level security;

drop policy if exists "ai_monthly_reviews_select_own" on public.ai_monthly_reviews;
create policy "ai_monthly_reviews_select_own" on public.ai_monthly_reviews
  for select to authenticated using (auth.uid() = user_id);

revoke insert, update, delete, truncate on public.ai_monthly_reviews from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6) Reprise de l'historique des questions
-- ---------------------------------------------------------------------------
-- ai_usage est créée vide ci-dessus : la reprise n'a lieu qu'une fois.
alter table public.ai_usage disable trigger ai_usage_append_only;
insert into public.ai_usage (user_id, kind, status, created_at)
select m.user_id, 'question', 'completed', m.created_at
from public.ai_messages m
where m.role = 'user'
  and not exists (select 1 from public.ai_usage);
alter table public.ai_usage enable trigger ai_usage_append_only;
