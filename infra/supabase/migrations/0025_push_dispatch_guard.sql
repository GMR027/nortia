-- 0025 · Guardia del push automático
-- En simple: la base solo pide el push si la persona lo tiene activo, la
-- categoría está encendida y no está en horario de silencio. Si algo falla,
-- el aviso se guarda igual y solo se omite el push.

create or replace function public.dispatch_notification_push()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  service_key text;
begin
  if public.notification_push_allowed(new.user_id, new.category) <> 'allowed' then
    return new;
  end if;

  select decrypted_secret
  into service_key
  from vault.decrypted_secrets
  where name = 'nortia_service_role_key';

  if service_key is null then
    -- La llave se configura al aplicar las migraciones; si falta, el aviso
    -- sigue guardándose y solo se omite el push.
    return new;
  end if;

  perform net.http_post(
    url := 'http://kong:8000/functions/v1/send-push',
    body := jsonb_build_object('notification_id', new.id),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || service_key
    )
  );

  return new;
exception
  when others then
    raise warning 'No se pudo encolar el push del aviso %: %', new.id, sqlerrm;
    return new;
end;
$$;

comment on function public.dispatch_notification_push() is
  'Envía el aviso recién creado a la función de push si las preferencias lo permiten.';

revoke all on function public.dispatch_notification_push() from public;

drop trigger if exists notifications_dispatch_push on public.notifications;
create trigger notifications_dispatch_push
  after insert on public.notifications
  for each row
  execute function public.dispatch_notification_push();
