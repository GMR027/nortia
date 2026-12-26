# Despliegue — Nortia en el clúster

Runbook del despliegue de Nortia en el clúster `microk8s` (namespace `nortia`).

## URLs

| Servicio | URL |
|---|---|
| App web / PWA | https://nortia.iguzman.com.mx |
| Panel de administración | https://nortia-admin.iguzman.com.mx |
| Supabase API (Kong) | https://nortia.iguzman.com.mx/sb |
| Valhalla | https://nortia.iguzman.com.mx/valhalla/status |
| Studio | Solo interno (`kubectl -n nortia port-forward svc/studio 3000:3000`) |

> `admin.nortia.iguzman.com.mx` no se usa porque el certificado universal de
> Cloudflare solo cubre subdominios de un nivel (`*.iguzman.com.mx`); por eso
> el panel vive en `nortia-admin.iguzman.com.mx`. Si algún día se habilita
> Total TLS/Advanced Certificate en Cloudflare para `admin.nortia`, basta
> cambiar `hosts.admin` en `helm/nortia/values.yaml`, `server_name` en
> `docker/nginx.conf` y volver a desplegar.

## Despliegue normal

```bash
cd ~/Documentos/programacion/Nortia
./deploy.sh                 # tag auto-incremental + build/push + helm upgrade
./deploy.sh 7               # usar un tag concreto
./deploy.sh --skip-build    # solo helm upgrade con el último tag
```

El script:

1. Verifica `docker`, `helm`, `kubectl` y la sesión de Docker Hub (`gmr27`).
2. Genera `helm/nortia/values.local.yaml` (permisos 0600, ignorado por git) si
   no existe, con secretos nuevos de producción y el SMTP de IONOS tomado de
   `.env` (`EMAIL_HOST_USER` / `EMAIL_HOST_PASSWORD`).
3. Sincroniza migraciones, scripts de BD, plantilla de correo, configuración de
   Valhalla y Kong dentro de `helm/nortia/files/`.
4. Construye y sube `gmr27/nortia:<tag>` (web + panel) y
   `gmr27/nortia-functions:<tag>`.
5. Ejecuta `helm upgrade --install nortia ./helm/nortia -n nortia` y espera
   los rollouts.

### Mapas de código

Cada compilación guarda en `infra/sourcemaps/<tag>/` los mapas para leer las
trazas de la página **Errores** del panel. No se publican ni se suben al
repositorio; consérvalos mientras esa versión esté en uso.

## Primer administrador

Después de registrarte en la app:

```bash
./deploy.sh --admin tu-correo@ejemplo.com
```

La primera cuenta promovida queda como `super_admin`.

## Valhalla

El PVC `nortia-valhalla-data` (5 GiB) contiene un dataset Valhalla 3.9.3
combinado con las cinco regiones publicadas: Colorado (EE. UU.), Baja
California Sur, Ciudad de México, Guadalajara/Jalisco y Monterrey/Nuevo León.
Se construyó en la PC y se cargó preconstruido; el clúster no descarga PBF ni
construye tiles.

Para reemplazarlo o recuperarlo desde la copia local:

```bash
/home/edgar/valhalla-build/dist/valhalla/upload-valhalla.sh
```

El script detiene `deployment/valhalla`, monta el PVC con un pod temporal,
reemplaza `valhalla_tiles.tar`, `admins.sqlite`, `timezones.sqlite`,
`valhalla.json` y `elevation_data/`, y reinicia Valhalla.

> No uses `./deploy.sh --seed-valhalla` con el directorio antiguo
> (`infra/valhalla/custom_files`, solo BCS): reemplazaría el dataset combinado
> por el de Baja California Sur. El PVC tiene `helm.sh/resource-policy: keep`,
> así que un `helm upgrade` normal no lo toca.

### Paquetes de rutas sin conexión

El PVC `nortia-route-packs` (10 GiB) se sirve de forma estática con el
deployment `route-packs` (Nginx) en `https://nortia.iguzman.com.mx/route-packs/`
mediante el Ingress `nortia-route-packs`. Contiene los paquetes `.tar.zst` de
cada región, los tarballs de teselas para la web en `/web/`, `catalog.json` y
`checksums.sha256`. La web/PWA y Android consumen ese catálogo; el clúster solo
sirve archivos y no calcula rutas para los paquetes.

Para regenerar y volver a subir los paquetes desde la PC:

```bash
/home/edgar/valhalla-build/package_regions.py
/home/edgar/valhalla-build/dist/upload-route-packs.sh
```

## Componentes en el namespace `nortia`

- `web`: Nginx con la PWA y el panel; Ingress `nortia-web` (TLS
  `nortia-cert`, `letsencrypt-prod`) y `nortia-api` (`/sb` → Kong, `/valhalla` → Valhalla).
- Supabase autoalojado: `db` (Postgres 17 + PVCs `nortia-db-data` y
  `nortia-db-config`), `auth`, `rest`, `realtime`, `storage` (PVC
  `nortia-storage-data`), `meta`, `studio`, `functions`, `mail-templates`, `kong`.
- `valhalla` con PVC `nortia-valhalla-data`.
- Job de Helm `post-install`/`post-upgrade` que aplica las migraciones de
  `infra/supabase/migrations` de forma idempotente (`schema_migrations`).
- Secret `nortia-secrets` con los secretos de Supabase/SMTP/VAPID.

Los PVCs tienen `helm.sh/resource-policy: keep` para no borrar datos al
desinstalar/actualizar el release.

## Verificación rápida

```bash
kubectl -n nortia get pods,svc,ingress,pvc
kubectl -n nortia get certificate nortia-cert
curl -sS -o /dev/null -w '%{http_code}\n' https://nortia.iguzman.com.mx/
curl -sS https://nortia.iguzman.com.mx/sb/auth/v1/health
curl -sS https://nortia.iguzman.com.mx/valhalla/status
curl -sS -o /dev/null -w '%{http_code}\n' https://nortia-admin.iguzman.com.mx/
```

`/sb/` debe responder 404 (Studio no está expuesto por Kong).
