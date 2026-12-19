-- 0028 · Aceptaciones legales y textos iniciales
-- En simple: guardamos la IP cifrada de quien acepta, publicamos las cuatro
-- plantillas legales y dejamos que solo el servidor escriba las aceptaciones.

alter table public.legal_documents
  add column if not exists requires_reacceptance boolean not null default false;

comment on column public.legal_documents.requires_reacceptance is
  'Si es true, quien ya tenía cuenta debe aceptar esta versión nueva.';

alter table public.legal_acceptances
  add column if not exists ip_hash text;

alter table public.legal_acceptances
  drop constraint if exists legal_acceptances_ip_hash_check;
alter table public.legal_acceptances
  add constraint legal_acceptances_ip_hash_check check (
    ip_hash is null or ip_hash ~ '^[0-9a-f]{64}$'
  );

comment on column public.legal_acceptances.ip_hash is
  'sha256(ip + salt). Nunca se guarda la IP en claro.';

create index if not exists legal_documents_type_effective_idx
  on public.legal_documents (type, effective_at desc);

-- Las versiones antiguas también son públicas: /legal/:type permite leerlas.
drop policy if exists "legal_documents_public_read" on public.legal_documents;
create policy "legal_documents_public_read" on public.legal_documents
  for select to anon, authenticated
  using (true);

-- El navegador ya no escribe aceptaciones: lo hacen las Edge Functions con la
-- llave de servicio, que son las únicas que pueden calcular la IP real.
drop policy if exists "legal_acceptances_insert_own" on public.legal_acceptances;

-- ─────────────────────────────────────────────────────────────
-- Textos iniciales (plantillas revisables)
-- ─────────────────────────────────────────────────────────────

insert into public.legal_documents (
  type,
  version,
  title_es,
  title_en,
  content_es,
  content_en,
  effective_at,
  is_active,
  requires_reacceptance
)
values
(
  'terms',
  '1.0',
  'Términos del servicio',
  'Terms of service',
  $terms_es$# Términos del servicio

**Versión 1.0 · Vigente desde el 12 de diciembre de 2026**

Nortia es un proyecto local de mapas y navegación. Al crear una cuenta o usar la aplicación aceptas estos términos. Si no estás de acuerdo, no uses el servicio.

## 1. Qué es Nortia

Nortia permite consultar mapas, buscar lugares, guardar sitios, calcular rutas, navegar, descargar mapas sin conexión y recibir avisos. Los datos del mapa proceden de OpenStreetMap y de otros servicios abiertos que se indican en los créditos.

## 2. Tu cuenta

- Debes dar información veraz y mantenerla actualizada.
- Eres responsable de tu contraseña, de tu segundo factor y del uso de tu cuenta.
- No puedes suplantar a otra persona ni crear cuentas para abusar del servicio.
- Si detectas un acceso no autorizado, cambia la contraseña y avísanos.

## 3. Uso permitido

Puedes usar Nortia para fines personales y para desplazarte. No puedes:

- usar el servicio para actividades ilícitas, engañosas o que vulneren derechos de terceros;
- intentar acceder a datos de otras personas, romper la seguridad o sobrecargar los servidores;
- extraer datos masivamente, revender el servicio o usar los mapas sin respetar sus licencias;
- subir contenido que no tengas derecho a compartir.

## 4. Contenido que subes

Las fotos, textos, lugares y recorridos que subes son **tu responsabilidad**. Debes tener los derechos necesarios para compartirlos. No puedes subir imágenes ilícitas, engañosas, violentas, íntimas sin consentimiento, ni contenido que vulnere la privacidad, la propiedad intelectual o la imagen de otras personas.

Nos concedes una licencia limitada para almacenar, mostrar y moderar ese contenido mientras uses Nortia. Puedes borrarlo cuando quieras. La moderación puede ocultar o retirar contenido que incumpla estas reglas.

## 5. Mapas, rutas y terceros

Los mapas, las rutas y los lugares pueden contener errores o quedar desactualizados. Nortia no garantiza que una ruta sea la más rápida, segura o accesible. Respeta las normas de tráfico, las señales y tu propio criterio.

El servicio se apoya en OpenStreetMap, Valhalla, Overpass, Nominatim, OpenFreeMap, OpenMapTiles, Sentinel-2 de EOX, AWS Terrain Tiles y otros servicios abiertos. Sus condiciones y créditos se muestran en la app.

## 6. Disponibilidad y uso responsable

Nortia es un servicio local y puede interrumpirse por mantenimiento, fallos, falta de conexión o causas ajenas. Los mapas sin conexión y la navegación son ayudas: no sustituyen un mapa oficial, una brújula ni los servicios de emergencia.

## 7. Límite de responsabilidad

En la medida permitida por la ley, Nortia no responde por daños indirectos, pérdida de datos, rutas incorrectas, retrasos o decisiones que tomes a partir de la información del mapa. Nada en estos términos excluye responsabilidades que no puedan excluirse legalmente.

## 8. Cambios

Podemos publicar nuevas versiones de estos términos. Si una versión exige aceptación, la app la mostrará antes de continuar. Las versiones anteriores quedan disponibles en el historial legal.

## 9. Contacto

Para dudas sobre estos términos escribe a **privacidad@nortia.local**.

*Plantilla inicial de Nortia: revísala y ajústala antes de un lanzamiento comercial.*$terms_es$,
  $terms_en$# Terms of service

**Version 1.0 · Effective 12 December 2026**

Nortia is a local maps and navigation project. By creating an account or using the application you accept these terms. If you do not agree, do not use the service.

## 1. What Nortia is

Nortia lets you view maps, search for places, save sites, calculate routes, navigate, download offline maps and receive notices. Map data comes from OpenStreetMap and other open services listed in the credits.

## 2. Your account

- Give truthful information and keep it up to date.
- You are responsible for your password, your second factor and the use of your account.
- Do not impersonate another person or create accounts to abuse the service.
- If you detect unauthorised access, change your password and tell us.

## 3. Permitted use

You may use Nortia for personal purposes and to get around. You may not:

- use the service for illegal or deceptive activities or to violate the rights of others;
- attempt to access other people's data, break security or overload the servers;
- scrape data at scale, resell the service or use maps without respecting their licences;
- upload content you do not have the right to share.

## 4. Content you upload

The photos, texts, places and tracks you upload are **your responsibility**. You must have the rights needed to share them. You may not upload illegal, deceptive, violent, non-consensual intimate content, or content that violates the privacy, intellectual property or image of others.

You grant us a limited licence to store, display and moderate that content while you use Nortia. You can delete it whenever you want. Moderation may hide or remove content that breaks these rules.

## 5. Maps, routes and third parties

Maps, routes and places may contain errors or be out of date. Nortia does not guarantee that a route is the fastest, safest or most accessible. Follow traffic rules, signs and your own judgement.

The service relies on OpenStreetMap, Valhalla, Overpass, Nominatim, OpenFreeMap, OpenMapTiles, Sentinel-2 by EOX, AWS Terrain Tiles and other open services. Their terms and credits are shown in the app.

## 6. Availability and responsible use

Nortia is a local service and may be interrupted by maintenance, failures, lack of connection or causes beyond our control. Offline maps and navigation are aids: they do not replace an official map, a compass or emergency services.

## 7. Limitation of liability

To the extent permitted by law, Nortia is not liable for indirect damages, data loss, incorrect routes, delays or decisions you make from the map information. Nothing in these terms excludes liability that cannot legally be excluded.

## 8. Changes

We may publish new versions of these terms. If a version requires acceptance, the app will show it before you continue. Previous versions remain available in the legal history.

## 9. Contact

For questions about these terms write to **privacidad@nortia.local**.

*Initial Nortia template: review and adapt it before a commercial launch.*$terms_en$,
  now(),
  true,
  true
),
(
  'privacy',
  '1.0',
  'Política de privacidad',
  'Privacy policy',
  $privacy_es$# Política de privacidad

**Versión 1.0 · Vigente desde el 12 de diciembre de 2026**

Esta política explica qué datos trata Nortia, para qué los usa y qué puedes hacer con ellos.

## 1. Responsable

Nortia es un proyecto local de mapas y navegación. Puedes contactar en **privacidad@nortia.local**.

## 2. Datos que tratamos

- **Cuenta:** correo, contraseña cifrada, nombre, usuario, foto de perfil, idioma y preferencias.
- **Contenido:** lugares guardados, fotos, recorridos y los datos que decidas añadir.
- **Ubicación:** solo si das permiso. Se usa para centrar el mapa y calcular rutas; no se guarda como historial permanente salvo que grabes un recorrido.
- **Mapas sin conexión:** zonas, fecha y progreso de descarga en tu dispositivo.
- **Notificaciones:** categorías, push, horario de silencio y suscripción del navegador.
- **Legal:** qué documento aceptaste, cuándo y un hash de la IP con sal (nunca la IP en claro).
- **Técnicos:** errores y registros mínimos para mantener el servicio seguro.

Las imágenes que subes son tu responsabilidad. No publiques datos personales de otras personas sin su consentimiento.

## 3. Para qué los usamos

- Crear y proteger tu cuenta.
- Mostrar el mapa, tus lugares, fotos y recorridos.
- Calcular rutas y guardar tus preferencias.
- Enviar avisos que hayas activado.
- Atender soporte, moderar contenido y cumplir obligaciones legales.
- Mejorar la estabilidad y la seguridad del servicio.

## 4. Base legal

Tratamos los datos necesarios para ejecutar el servicio que pides, con tu consentimiento para la ubicación y las notificaciones, y con interés legítimo en la seguridad y la moderación. Puedes retirar el consentimiento cuando quieras.

## 5. Conservación

- La cuenta y su contenido se conservan mientras no la borres.
- Los avisos de la bandeja se borran a los **30 días**.
- Las exportaciones de datos caducan a las **24 horas**.
- Las aceptaciones legales se conservan como prueba mientras exista la cuenta.
- Los registros técnicos se conservan el tiempo mínimo necesario.

## 6. Con quién se comparte

Nortia se ejecuta en un Supabase autoalojado. No vendemos tus datos. Los proveedores de mapas, teselas, búsqueda y rutas pueden recibir la petición necesaria (por ejemplo, una coordenada o una ruta) para responder. Esos servicios tienen sus propias políticas. No enviamos tus fotos ni tu correo a esos proveedores.

## 7. Tus derechos

Puedes acceder a tus datos, exportarlos en un ZIP desde **Ajustes → Zona de peligro**, corregirlos, borrarlos o pedir que dejemos de tratarlos. También puedes escribir a **privacidad@nortia.local**. Responderemos en el plazo que exija la ley aplicable.

## 8. Seguridad

Usamos cifrado en tránsito, contraseñas cifradas, verificación de correo, segundo factor opcional, RLS y copias de seguridad. Ningún sistema es perfecto: si detectas un problema, avísanos.

## 9. Menores

Nortia no está dirigido a menores de edad sin la autorización de quien ejerza su tutela. Si crees que una cuenta incumple esta regla, escríbenos.

## 10. Cambios y contacto

Si cambiamos esta política de forma relevante, la app pedirá una nueva aceptación cuando corresponda. Las versiones anteriores quedan disponibles. Contacto: **privacidad@nortia.local**.

*Plantilla inicial de Nortia: revísala y ajústala antes de un lanzamiento comercial.*$privacy_es$,
  $privacy_en$# Privacy policy

**Version 1.0 · Effective 12 December 2026**

This policy explains what data Nortia processes, why it uses it and what you can do with it.

## 1. Controller

Nortia is a local maps and navigation project. You can contact us at **privacidad@nortia.local**.

## 2. Data we process

- **Account:** email, encrypted password, name, username, profile photo, language and preferences.
- **Content:** saved places, photos, tracks and any data you choose to add.
- **Location:** only with your permission. It is used to centre the map and calculate routes; it is not stored as permanent history unless you record a track.
- **Offline maps:** regions, date and download progress on your device.
- **Notifications:** categories, push, quiet hours and browser subscription.
- **Legal:** which document you accepted, when, and a salted hash of the IP (never the IP in clear).
- **Technical:** errors and minimal logs to keep the service secure.

Photos you upload are your responsibility. Do not publish other people's personal data without their consent.

## 3. Why we use it

- Create and protect your account.
- Show the map, your places, photos and tracks.
- Calculate routes and save your preferences.
- Send notices you have enabled.
- Provide support, moderate content and meet legal obligations.
- Improve the stability and security of the service.

## 4. Legal basis

We process the data needed to provide the service you request, with your consent for location and notifications, and with a legitimate interest in security and moderation. You can withdraw consent at any time.

## 5. Retention

- Your account and content are kept until you delete it.
- Notices in the inbox are deleted after **30 days**.
- Data exports expire after **24 hours**.
- Legal acceptances are kept as evidence while the account exists.
- Technical logs are kept for the minimum necessary time.

## 6. Who we share with

Nortia runs on self-hosted Supabase. We do not sell your data. Map, tile, search and routing providers may receive the request needed to answer (for example, a coordinate or a route). Those services have their own policies. We do not send your photos or email to those providers.

## 7. Your rights

You can access your data, export it as a ZIP from **Settings → Danger zone**, correct it, delete it or ask us to stop processing it. You can also write to **privacidad@nortia.local**. We will respond within the period required by applicable law.

## 8. Security

We use encryption in transit, encrypted passwords, email verification, optional two-step protection, RLS and backups. No system is perfect: if you detect a problem, tell us.

## 9. Minors

Nortia is not aimed at minors without the authorisation of their guardian. If you believe an account breaks this rule, write to us.

## 10. Changes and contact

If we change this policy in a relevant way, the app will ask for a new acceptance when appropriate. Previous versions remain available. Contact: **privacidad@nortia.local**.

*Initial Nortia template: review and adapt it before a commercial launch.*$privacy_en$,
  now(),
  true,
  true
),
(
  'cookies',
  '1.0',
  'Política de cookies',
  'Cookie policy',
  $cookies_es$# Política de cookies

**Versión 1.0 · Vigente desde el 12 de diciembre de 2026**

Nortia no usa cookies publicitarias ni de análisis. Usa almacenamiento técnico necesario para que la app funcione.

## 1. Qué guardamos

- **Sesión:** el navegador guarda el token de acceso para mantenerte dentro.
- **Idioma y preferencias:** el idioma, el estilo del mapa, el marcador y la voz.
- **Mapas sin conexión:** teselas y regiones en IndexedDB/Cache API.
- **Datos pendientes:** fotos, lugares y recorridos que aún no se han sincronizado.
- **Service worker:** el shell de la app para abrirla sin conexión.
- **Avisos:** qué avisos has descartado y qué versiones has visto.

## 2. Para qué sirven

Son necesarios para iniciar sesión, recordar tus ajustes, usar el mapa sin conexión y no repetir avisos. No los usamos para publicidad ni para crear perfiles de navegación.

## 3. Servicios externos

Las teselas, la búsqueda y las rutas se piden a servicios como OpenFreeMap, OpenMapTiles, EOX, AWS Terrain Tiles, Nominatim, Overpass y Valhalla. Esos servicios pueden recibir tu IP y el user-agent para responder. Nortia no les envía tus fotos ni tu correo.

## 4. Cómo borrarlo

Puedes borrar los datos del sitio desde los ajustes del navegador. Si lo haces, se perderán la sesión, los mapas descargados y los datos que aún no se hayan sincronizado. Para borrar tu cuenta y sus datos usa **Ajustes → Zona de peligro**.

## 5. Cambios

Si añadimos cookies o almacenamiento no esencial, actualizaremos esta política y pediremos el consentimiento que corresponda. Contacto: **privacidad@nortia.local**.

*Plantilla inicial de Nortia: revísala y ajústala antes de un lanzamiento comercial.*$cookies_es$,
  $cookies_en$# Cookie policy

**Version 1.0 · Effective 12 December 2026**

Nortia does not use advertising or analytics cookies. It uses technical storage needed for the app to work.

## 1. What we store

- **Session:** the browser stores the access token to keep you signed in.
- **Language and preferences:** language, map style, marker and voice.
- **Offline maps:** tiles and regions in IndexedDB/Cache API.
- **Pending data:** photos, places and tracks not yet synced.
- **Service worker:** the app shell so it can open offline.
- **Notices:** which notices you dismissed and which versions you have seen.

## 2. What they are for

They are needed to sign in, remember your settings, use the map offline and avoid repeating notices. We do not use them for advertising or to build browsing profiles.

## 3. Third-party services

Tiles, search and routes are requested from services such as OpenFreeMap, OpenMapTiles, EOX, AWS Terrain Tiles, Nominatim, Overpass and Valhalla. Those services may receive your IP and user-agent to respond. Nortia does not send them your photos or email.

## 4. How to delete it

You can clear site data from your browser settings. If you do, you will lose your session, downloaded maps and any data not yet synced. To delete your account and its data use **Settings → Danger zone**.

## 5. Changes

If we add non-essential cookies or storage, we will update this policy and ask for the appropriate consent. Contact: **privacidad@nortia.local**.

*Initial Nortia template: review and adapt it before a commercial launch.*$cookies_en$,
  now(),
  true,
  false
),
(
  'legal_notice',
  '1.0',
  'Aviso legal',
  'Legal notice',
  $notice_es$# Aviso legal

**Versión 1.0 · Vigente desde el 12 de diciembre de 2026**

## 1. Titular

Nortia es un proyecto local de mapas y navegación. Para asuntos legales o de privacidad puedes escribir a **privacidad@nortia.local**.

Esta versión no publica una razón social ni un RFC porque el servicio se ofrece como proyecto local, no como sociedad mercantil. Si se comercializa, el titular añadirá su nombre legal, RFC y domicilio.

## 2. Objeto

Este aviso regula el acceso a la información y al servicio de Nortia: mapas, lugares, rutas, navegación, mapas sin conexión y avisos. El uso de la app también se rige por los Términos del servicio y la Política de privacidad.

## 3. Propiedad intelectual

El código, el diseño y los textos propios de Nortia pertenecen a sus autores. Los datos del mapa pertenecen a OpenStreetMap y a sus colaboradores; las teselas, el relieve, las imágenes de satélite y los servicios de rutas pertenecen a sus respectivos proveedores. Se muestran sus créditos en la app.

## 4. Contenido de las personas usuarias

Las fotos, textos, lugares y recorridos que sube cada persona son **responsabilidad de quien los sube**. Debe tener derechos para compartirlos y no puede publicar contenido ilícito, engañoso, violento, íntimo sin consentimiento ni que vulnere derechos de terceros. Nortia puede ocultar o retirar contenido que incumpla las normas.

## 5. Enlaces

La app puede enlazar a sitios de terceros, como OpenStreetMap. No controlamos su contenido ni sus políticas. Al abrirlos, se aplican sus condiciones.

## 6. Responsabilidad

Nortia ofrece información y herramientas de ayuda, no un servicio de emergencia. No garantiza la exactitud permanente de mapas, rutas o lugares. En la medida permitida por la ley, no responde por daños derivados de decisiones tomadas a partir de esa información.

## 7. Legislación

Este aviso se rige por la legislación de los Estados Unidos Mexicanos. Cualquier controversia se someterá a los tribunales competentes de La Paz, Baja California Sur, salvo que una norma imperativa disponga otra cosa.

*Plantilla inicial de Nortia: revísala y ajústala antes de un lanzamiento comercial.*$notice_es$,
  $notice_en$# Legal notice

**Version 1.0 · Effective 12 December 2026**

## 1. Owner

Nortia is a local maps and navigation project. For legal or privacy matters you can write to **privacidad@nortia.local**.

This version does not publish a company name or RFC because the service is offered as a local project, not as a commercial company. If it is commercialised, the owner will add its legal name, RFC and address.

## 2. Purpose

This notice governs access to Nortia's information and service: maps, places, routes, navigation, offline maps and notices. Use of the app is also governed by the Terms of service and the Privacy policy.

## 3. Intellectual property

Nortia's own code, design and texts belong to their authors. Map data belongs to OpenStreetMap and its contributors; tiles, relief, satellite imagery and routing services belong to their respective providers. Their credits are shown in the app.

## 4. User content

The photos, texts, places and tracks each person uploads are **the responsibility of the person who uploads them**. They must have the rights to share them and may not publish illegal, deceptive, violent, non-consensual intimate content or content that violates the rights of others. Nortia may hide or remove content that breaks the rules.

## 5. Links

The app may link to third-party sites such as OpenStreetMap. We do not control their content or policies. Their terms apply when you open them.

## 6. Liability

Nortia provides information and aid tools, not an emergency service. It does not guarantee the permanent accuracy of maps, routes or places. To the extent permitted by law, it is not liable for damages arising from decisions based on that information.

## 7. Governing law

This notice is governed by the laws of the United Mexican States. Any dispute will be submitted to the competent courts of La Paz, Baja California Sur, unless a mandatory rule provides otherwise.

*Initial Nortia template: review and adapt it before a commercial launch.*$notice_en$,
  now(),
  true,
  false
)
on conflict (type, version) do nothing;
