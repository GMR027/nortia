-- 0052 · Contacto legal por la app
-- En simple: los textos 1.0 mandaban a un correo que no existe. La 1.1 solo
-- cambia el contacto y conserva la marca de reaceptación: sin ella, a quien
-- nunca aceptó los términos no se le pedirían.

insert into public.legal_documents (
  type, version, title_es, title_en, content_es, content_en,
  effective_at, is_active, requires_reacceptance
)
select
  d.type,
  '1.1',
  d.title_es,
  d.title_en,
  regexp_replace(
    replace(d.content_es, '**privacidad@nortia.local**',
      '**Soporte** (en la app: Ajustes → Soporte)'),
    '\*\*Versión 1\.0[^*]*\*\*',
    '**Versión 1.1 · Vigente desde el 23 de diciembre de 2026**'
  ),
  regexp_replace(
    replace(d.content_en, '**privacidad@nortia.local**',
      '**Support** (in the app: Settings → Support)'),
    '\*\*Version 1\.0[^*]*\*\*',
    '**Version 1.1 · Effective 23 December 2026**'
  ),
  now(),
  true,
  d.requires_reacceptance
from public.legal_documents d
where d.version = '1.0'
  and d.is_active
  and (d.content_es like '%privacidad@nortia.local%'
    or d.content_en like '%privacidad@nortia.local%')
on conflict (type, version) do nothing;
