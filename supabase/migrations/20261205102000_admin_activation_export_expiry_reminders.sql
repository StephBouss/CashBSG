-- Audit du 5 décembre 2026 — trois fonctionnalités de lancement.
--
-- 1) Activation manuelle d'une formule par un administrateur
--    (paiement Mobile Money encaissé hors application) :
--    admin_activate_upgrade(request_id, months) / admin_reject_upgrade(request_id).
--    Vérifient is_current_user_admin() côté serveur, passent par le drapeau
--    app.bypass_privilege_guard (même mécanisme que downgrade_expired_plans),
--    journalisent dans admin_audit_log et préviennent l'utilisateur.
--
-- 2) Export des données (droit d'accès / portabilité, loi 025/2023) :
--    export_my_data() renvoie en JSON toutes les lignes de l'appelant, sans
--    la fenêtre d'historique appliquée par RLS aux comptes Free.
--
-- 3) Relances d'expiration générées par une tâche planifiée quotidienne
--    (generate_plan_expiry_reminders) au lieu du navigateur : un abonné qui
--    ne se connecte pas est désormais prévenu (notification in-app ; l'envoi
--    par email viendra avec le SMTP transactionnel).
--
-- Rollback :
--   select cron.unschedule('generate-plan-expiry-reminders-daily');
--   drop function if exists public.generate_plan_expiry_reminders();
--   drop function if exists public.export_my_data();
--   drop function if exists public.admin_reject_upgrade(uuid);
--   drop function if exists public.admin_activate_upgrade(uuid, integer);
--   alter table public.upgrade_requests drop column if exists processed_at, drop column if exists processed_by;

alter table public.upgrade_requests
  add column if not exists processed_at timestamptz,
  add column if not exists processed_by uuid references auth.users(id) on delete set null;

-- 1) ------------------------------------------------------------------------
create or replace function public.admin_activate_upgrade(p_request_id uuid, p_months integer)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.upgrade_requests%rowtype;
  v_profile public.profiles%rowtype;
  v_base timestamptz;
  v_expires timestamptz;
begin
  if not public.is_current_user_admin() then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;
  if p_months is null or p_months < 1 or p_months > 24 then
    raise exception 'Durée invalide (1 à 24 mois).';
  end if;

  select * into v_req from public.upgrade_requests where id = p_request_id for update;
  if not found then
    raise exception 'Demande introuvable.';
  end if;
  if v_req.status <> 'en_attente' then
    raise exception 'Cette demande a déjà été traitée.';
  end if;

  select * into v_profile from public.profiles where id = v_req.user_id for update;

  -- Renouvellement de la même formule encore active : on prolonge à partir
  -- de l'échéance en cours au lieu de faire perdre les jours restants.
  v_base := now();
  if v_profile.plan = v_req.requested_plan and v_profile.plan_expires_at > now() then
    v_base := v_profile.plan_expires_at;
  end if;
  v_expires := v_base + make_interval(months => p_months);

  perform set_config('app.bypass_privilege_guard', 'on', true);
  update public.profiles
  set plan = v_req.requested_plan, plan_expires_at = v_expires
  where id = v_req.user_id;
  perform set_config('app.bypass_privilege_guard', 'off', true);

  update public.upgrade_requests
  set status = 'validee', processed_at = now(), processed_by = auth.uid()
  where id = p_request_id;

  insert into public.admin_audit_log (admin_id, action)
  values (auth.uid(), 'activation_formule:' || v_req.id || ':' || v_req.requested_plan || ':' || p_months || 'm');

  insert into public.notifications (user_id, type, title, message, dedupe_key)
  values (
    v_req.user_id,
    'plan_activated',
    'Votre formule est activée',
    'Votre formule ' || coalesce((select label from public.plan_catalog where plan = v_req.requested_plan), v_req.requested_plan)
      || ' est active jusqu''au ' || to_char(v_expires at time zone 'Africa/Libreville', 'DD/MM/YYYY') || '. Merci !',
    'plan_activated_' || v_req.id
  )
  on conflict (user_id, dedupe_key) do nothing;

  return v_expires;
end;
$$;

create or replace function public.admin_reject_upgrade(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.upgrade_requests%rowtype;
begin
  if not public.is_current_user_admin() then
    raise exception 'Accès réservé aux administrateurs.' using errcode = '42501';
  end if;

  select * into v_req from public.upgrade_requests where id = p_request_id for update;
  if not found or v_req.status <> 'en_attente' then
    raise exception 'Demande introuvable ou déjà traitée.';
  end if;

  update public.upgrade_requests
  set status = 'refusee', processed_at = now(), processed_by = auth.uid()
  where id = p_request_id;

  insert into public.admin_audit_log (admin_id, action)
  values (auth.uid(), 'refus_formule:' || v_req.id);

  insert into public.notifications (user_id, type, title, message, dedupe_key)
  values (
    v_req.user_id,
    'plan_request_rejected',
    'Demande de formule non validée',
    'Votre demande de changement de formule n''a pas pu être validée. Contactez-nous pour en savoir plus.',
    'plan_request_rejected_' || v_req.id
  )
  on conflict (user_id, dedupe_key) do nothing;
end;
$$;

revoke execute on function public.admin_activate_upgrade(uuid, integer) from public, anon;
revoke execute on function public.admin_reject_upgrade(uuid) from public, anon;
grant execute on function public.admin_activate_upgrade(uuid, integer) to authenticated;
grant execute on function public.admin_reject_upgrade(uuid) to authenticated;

-- 2) ------------------------------------------------------------------------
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
    'upgrade_requests', coalesce((select jsonb_agg(to_jsonb(t) - 'processed_by' order by t.created_at) from public.upgrade_requests t where t.user_id = v_uid), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- 3) ------------------------------------------------------------------------
-- Un seul rappel par palier (15, 10, 5, 0 jours) : le palier le plus proche
-- atteint. Si la tâche saute un jour, le palier suivant est quand même émis.
create or replace function public.generate_plan_expiry_reminders()
returns void
language sql
security definer
set search_path = public
as $$
  with due as (
    select
      p.id as user_id,
      p.plan_expires_at,
      ((p.plan_expires_at at time zone 'Africa/Libreville')::date
        - (now() at time zone 'Africa/Libreville')::date) as remaining
    from public.profiles p
    where p.plan <> 'free'
      and p.plan_expires_at is not null
      and p.plan_expires_at > now() - interval '1 day'
  ), milestone as (
    select d.*, (select min(m) from unnest(array[15, 10, 5, 0]) m where d.remaining <= m) as m
    from due d
    where d.remaining between 0 and 15
  )
  insert into public.notifications (user_id, type, title, message, dedupe_key)
  select
    user_id,
    'plan_expiry',
    case when m = 0 then 'Votre abonnement expire aujourd''hui'
         else 'Votre abonnement expire dans ' || remaining || ' jour' || case when remaining > 1 then 's' else '' end end,
    case when m = 0 then 'Renouvelez votre offre dès maintenant pour continuer à en profiter sans interruption.'
         else 'Pensez à renouveler votre offre avant le '
              || to_char(plan_expires_at at time zone 'Africa/Libreville', 'DD/MM/YYYY') || '.' end,
    'plan_expiry_' || to_char(plan_expires_at at time zone 'UTC', 'YYYYMMDDHH24MISS') || '_' || m
  from milestone
  on conflict (user_id, dedupe_key) do nothing;
$$;

revoke execute on function public.generate_plan_expiry_reminders() from public, anon, authenticated;
grant execute on function public.generate_plan_expiry_reminders() to service_role;

select cron.schedule(
  'generate-plan-expiry-reminders-daily',
  '0 7 * * *',
  $$select public.generate_plan_expiry_reminders();$$
);
