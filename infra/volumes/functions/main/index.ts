// Router mínimo de Edge Functions.
// En simple: recibe /functions/v1/nombre y ejecuta la carpeta correspondiente.
declare const EdgeRuntime: {
  userWorkers: {
    create(options: {
      servicePath: string
      memoryLimitMb: number
      workerTimeoutMs: number
      noModuleCache: boolean
      importMapPath: string
      envVars: Array<[string, string]>
    }): Promise<{ fetch(request: Request): Promise<Response> }>
  }
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, accept-profile, content-profile',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }

  const { pathname } = new URL(request.url)
  const serviceName = pathname.split('/').filter(Boolean)[0]

  if (!serviceName) {
    return json({ error: 'function_not_found' }, 404)
  }

  const servicePath = `/home/deno/functions/${serviceName}`

  try {
    const info = await Deno.stat(servicePath)
    if (!info.isDirectory) return json({ error: 'function_not_found' }, 404)
  } catch {
    return json({ error: 'function_not_found' }, 404)
  }

  try {
    const worker = await EdgeRuntime.userWorkers.create({
      servicePath,
      memoryLimitMb: 256,
      workerTimeoutMs: 400_000,
      noModuleCache: false,
      importMapPath: '/home/deno/functions/deno.jsonc',
      envVars: Object.entries(Deno.env.toObject()) as Array<[string, string]>,
    })

    return await worker.fetch(request)
  } catch (error) {
    console.error('Edge function failed to start:', error)
    return json({ error: 'function_unavailable' }, 503)
  }
})
