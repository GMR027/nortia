-- 0032 · Rol de super-administrador
-- En simple: añadimos el rol que puede cambiar quién es admin.

alter type public.user_role
  add value if not exists 'super_admin';
