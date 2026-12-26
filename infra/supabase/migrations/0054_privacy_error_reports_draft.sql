-- 0054 · Borrador de privacidad: informes de errores
-- En simple: prepara la versión 1.2 con lo que cuenta 0053. Queda INACTIVA:
-- nadie la ve hasta que el equipo la revise y la active en el panel
-- (Contenido → Legal). Al activarla, la app pedirá aceptarla de nuevo.

insert into public.legal_documents (
  type, version, title_es, title_en, content_es, content_en,
  effective_at, is_active, requires_reacceptance
)
select
  d.type,
  '1.2',
  d.title_es,
  d.title_en,
  regexp_replace(
    replace(
      replace(
        d.content_es,
        '- **Técnicos:** errores y registros mínimos para mantener el servicio seguro.',
        '- **Técnicos:** registros mínimos para mantener el servicio seguro y, si algo falla en la app, un informe con el error, la versión y la pantalla. El informe no incluye tu cuenta, tu correo, tu ubicación ni tus búsquedas, y puedes desactivarlo en **Ajustes → Privacidad**.'
      ),
      '- Los registros técnicos se conservan el tiempo mínimo necesario.',
      '- Los informes de errores se borran a los **90 días** de la última vez que ocurrió el fallo. Los demás registros técnicos se conservan el tiempo mínimo necesario.'
    ),
    '\*\*Versión 1\.1[^*]*\*\*',
    '**Versión 1.2 · Vigente desde su publicación en la app**'
  ),
  regexp_replace(
    replace(
      replace(
        d.content_en,
        '- **Technical:** errors and minimal logs to keep the service secure.',
        '- **Technical:** minimal logs to keep the service secure and, if something fails in the app, a report with the error, the version and the screen. The report does not include your account, your email, your location or your searches, and you can turn it off in **Settings → Privacy**.'
      ),
      '- Technical logs are kept for the minimum necessary time.',
      '- Error reports are deleted **90 days** after the failure last happened. Other technical logs are kept for the minimum necessary time.'
    ),
    '\*\*Version 1\.1[^*]*\*\*',
    '**Version 1.2 · Effective from its publication in the app**'
  ),
  now(),
  false,
  d.requires_reacceptance
from public.legal_documents d
where d.type = 'privacy'
  and d.version = '1.1'
  and d.content_es like '%- **Técnicos:** errores y registros mínimos%'
  and d.content_en like '%- **Technical:** errors and minimal logs%'
on conflict (type, version) do nothing;
