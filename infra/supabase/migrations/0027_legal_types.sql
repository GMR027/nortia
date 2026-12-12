-- 0027 · Tipo de documento legal
-- En simple: añadimos el aviso legal a los documentos que ya existían.
-- Va en una migración aparte porque PostgreSQL no permite usar un valor nuevo
-- del enum en la misma transacción en la que se crea.

alter type public.legal_document_type
  add value if not exists 'legal_notice';
