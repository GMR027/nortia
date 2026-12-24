-- 0050 · Segundo paso exigido también en los archivos
-- En simple: fotos, exportaciones y adjuntos piden el código si la cuenta lo usa.

drop policy if exists nortia_mfa_required on storage.objects;
create policy nortia_mfa_required
  on storage.objects
  as restrictive
  for all
  to authenticated
  using (
    bucket_id = 'app-releases' or (select public.mfa_satisfied())
  )
  with check ((select public.mfa_satisfied()));
