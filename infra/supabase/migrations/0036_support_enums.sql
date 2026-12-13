-- 0036 · Categorías de soporte
-- En simple: añadimos los tipos de ticket que puede elegir la persona.

alter type public.ticket_category
  add value if not exists 'bug';

alter type public.ticket_category
  add value if not exists 'feature';
