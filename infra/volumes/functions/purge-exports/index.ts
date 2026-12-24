import {
  handleOptions,
  json,
  requireServiceRole,
  serviceClient,
} from '../_shared/http.ts'

const BATCH = 100
const MAX_BATCHES = 20

type ExpiredExport = {
  id: string
  bucket_name: string
  object_path: string | null
}

/** Borra los ZIP de datos personales que ya vencieron. La llama pg_cron. */
Deno.serve(async (request: Request) => {
  const options = handleOptions(request)
  if (options) return options

  if (request.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405)
  }
  if (!requireServiceRole(request)) {
    return json({ error: 'forbidden' }, 403)
  }

  const service = serviceClient()
  let purged = 0

  try {
    for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
      const { data, error } = await service
        .from('data_exports')
        .select('id,bucket_name,object_path')
        .eq('status', 'ready')
        .lte('expires_at', new Date().toISOString())
        .order('expires_at')
        .limit(BATCH)
      if (error) throw error

      const rows = (data ?? []) as ExpiredExport[]
      if (rows.length === 0) break

      const byBucket = new Map<string, string[]>()
      for (const row of rows) {
        if (!row.object_path) continue
        const paths = byBucket.get(row.bucket_name) ?? []
        paths.push(row.object_path)
        byBucket.set(row.bucket_name, paths)
      }

      // Primero el archivo: si falla, la fila sigue lista para reintentar.
      for (const [bucket, paths] of byBucket) {
        const { error: removeError } = await service.storage
          .from(bucket)
          .remove(paths)
        if (removeError) throw removeError
      }

      const { error: updateError } = await service
        .from('data_exports')
        .update({ status: 'expired', object_path: null })
        .in('id', rows.map((row) => row.id))
      if (updateError) throw updateError

      purged += rows.length
      if (rows.length < BATCH) break
    }

    return json({ purged })
  } catch (error) {
    console.error('purge-exports failed', error)
    return json({ error: 'purge_failed', purged }, 500)
  }
})
