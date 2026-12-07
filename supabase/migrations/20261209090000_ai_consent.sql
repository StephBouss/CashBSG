-- Consentement exprès au transfert vers l'assistant IA (DeepSeek, Chine).
--
-- Loi n°001/2011 modifiée par la loi n°025/2023 :
--   art. 72  : le consentement doit pouvoir être démontré ; l'acceptation des
--              CGU ne suffit pas ; il prend la forme d'une case à cocher.
--   art. 73  : il peut être retiré à tout moment.
--   art. 173 : transfert vers un État sans protection suffisante permis avec
--              le consentement exprès de la personne.
--
-- ai_consent_at = date du consentement, null = pas de consentement (ou retiré).
-- La fonction ai-advisor refuse tout appel tant qu'il vaut null.

alter table public.profiles
  add column if not exists ai_consent_at timestamptz;

comment on column public.profiles.ai_consent_at is
  'Date du consentement exprès à l''envoi de données à l''assistant IA (DeepSeek, Chine). null = pas de consentement.';

-- La date est toujours posée par le serveur : un client ne peut pas antidater
-- son consentement en écrivant directement dans la colonne.
create or replace function public.stamp_ai_consent()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.ai_consent_at is distinct from old.ai_consent_at and new.ai_consent_at is not null then
    new.ai_consent_at := now();
  end if;
  return new;
end;
$$;

create trigger trg_stamp_ai_consent
before update of ai_consent_at on public.profiles
for each row execute function public.stamp_ai_consent();

-- Donner (true) ou retirer (false) son consentement. Renvoie la nouvelle date.
create or replace function public.set_ai_consent(p_consent boolean)
returns timestamptz
language sql
security invoker
set search_path = public
as $$
  update public.profiles
     set ai_consent_at = case when p_consent then now() else null end
   where id = auth.uid()
  returning ai_consent_at;
$$;

revoke all on function public.set_ai_consent(boolean) from public, anon;
grant execute on function public.set_ai_consent(boolean) to authenticated;
revoke all on function public.stamp_ai_consent() from public, anon, authenticated;
