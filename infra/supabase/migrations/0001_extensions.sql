-- 0001 · Extensiones necesarias
-- En simple: instalamos las herramientas que entienden UUID, criptografía y mapas.
-- Nota: este archivo se aplica con el usuario supabase_admin porque PostGIS
-- necesita permisos de superusuario.

create schema if not exists extensions;

create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists postgis with schema extensions;

grant usage on schema extensions to postgres, anon, authenticated, service_role;
grant execute on all functions in schema extensions to postgres, anon, authenticated, service_role;
