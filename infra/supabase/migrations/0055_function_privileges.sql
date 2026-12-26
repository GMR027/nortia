-- 0055 · Permisos de funciones iguales en cualquier instalación
-- En simple: la imagen de Supabase da permiso a todo el mundo sobre cada
-- función nueva de `public`. En producción ese permiso por defecto se quitó al
-- recrear el esquema, pero en una instalación desde cero seguía ahí y dejaba
-- abiertas funciones internas (por ejemplo, la exportación de datos).
-- Aquí se retira lo que sobra. Donde ya estaba bien, no cambia nada.

alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated, service_role;

revoke execute on function
  public.admin_assign_ticket(uuid,uuid),
  public.admin_moderate_photo(uuid,public.photo_status,text),
  public.admin_overview(),
  public.admin_reply_ticket(uuid,text),
  public.admin_resolve_report(uuid,public.report_status),
  public.admin_set_premium(uuid,boolean),
  public.admin_set_role(uuid,public.user_role),
  public.admin_set_ticket_status(uuid,public.ticket_status),
  public.admin_ticket_detail(uuid),
  public.admin_user_detail(uuid),
  public.admin_users(text,integer,integer),
  public.list_my_sessions(),
  public.register_push_subscription(text,text,text,text),
  public.support_create_ticket(text,text,public.ticket_category,text,text,text,text,bigint),
  public.support_my_tickets(),
  public.username_available(text)
from anon, service_role;

revoke execute on function
  public.audit_admin_content_change(),
  public.deactivate_previous_legal_documents(),
  public.dispatch_notification_push(),
  public.flag_reported_photo(),
  public.handle_new_user(),
  public.handle_new_user_preferences(),
  public.notify_new_app_version(),
  public.notify_photo_rejected(),
  public.protect_profile_ban(),
  public.protect_profile_premium(),
  public.require_mfa()
from anon, authenticated, service_role;

revoke execute on function
  public.support_inbox(boolean),
  public.support_mark_read(uuid),
  public.support_notify(uuid,public.support_tickets,boolean),
  public.support_notify_team(public.support_tickets),
  public.support_send_message(uuid,text),
  public.support_ticket_opened(),
  public.support_ticket_removed()
from service_role;

revoke execute on function
  public.export_user_data(uuid),
  public.notification_push_allowed(uuid,public.notification_category),
  public.purge_expired_notifications(),
  public.request_export_purge()
from anon, authenticated;

revoke execute on function
  public.is_super_admin(),
  public.log_admin_action(text,text,text,jsonb),
  public.protect_photo_status(),
  public.protect_profile_role()
from anon;
