-- Ajoute la fréquence "quotidien" à la génération de récurrences de revenus
-- (20260806130000_recurring_incomes.sql gérait mensuel/hebdomadaire/annuel).
--
-- Rollback : recréer la fonction précédente sans la branche 'quotidien'
-- (voir 20260806130000_recurring_incomes.sql pour le corps original).

create or replace function public.generate_recurring_income_occurrences()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_root record;
  v_last_date date;
  v_next_date date;
  v_step interval;
  v_iterations integer;
begin
  for v_root in
    select * from public.incomes
    where recurrence_source_id is null
      and frequence is not null
      and recurrence_active = true
      and deleted_at is null
  loop
    v_step := case v_root.frequence
      when 'quotidien' then interval '1 day'
      when 'hebdomadaire' then interval '7 days'
      when 'mensuel' then interval '1 month'
      when 'annuel' then interval '1 year'
      else null
    end;

    if v_step is null then
      continue;
    end if;

    -- max(date) SANS "deleted_at is null" : une occurrence supprimée par
    -- l'utilisateur reste "déjà générée" et ne doit pas être recréée.
    select max(date) into v_last_date
    from public.incomes
    where id = v_root.id or recurrence_source_id = v_root.id;

    v_next_date := (v_last_date + v_step)::date;
    v_iterations := 0;

    while v_next_date <= current_date and v_iterations < 500 loop
      insert into public.incomes (user_id, category_id, nom, montant, frequence, date, recurrence_source_id, recurrence_active)
      values (v_root.user_id, v_root.category_id, v_root.nom, v_root.montant, v_root.frequence, v_next_date, v_root.id, true)
      on conflict (recurrence_source_id, date) where recurrence_source_id is not null do nothing;

      v_last_date := v_next_date;
      v_next_date := (v_last_date + v_step)::date;
      v_iterations := v_iterations + 1;
    end loop;
  end loop;
end;
$$;
