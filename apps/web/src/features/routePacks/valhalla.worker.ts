import { loadValhalla } from '@adret-maps/valhalla-wasm'
import wasmUrl from '@adret-maps/valhalla-wasm/valhalla.wasm?url'
import { ROUTE_PACKS_OPFS_DIR } from './types'

type TarEntry = {
  offset: number
  size: number
}

type WorkerEngine = {
  route(request: string | object): unknown
  reset?: () => void
}

type WorkerScope = {
  onmessage: ((event: MessageEvent) => void) | null
  postMessage(message: unknown): void
}

const scope = self as unknown as WorkerScope
const decoder = new TextDecoder()

let syncHandle: FileSystemSyncAccessHandle | null = null
let engine: WorkerEngine | null = null

function readBytes(
  handle: FileSystemSyncAccessHandle,
  offset: number,
  size: number,
): Uint8Array {
  const buffer = new Uint8Array(size)
  let read = 0
  while (read < size) {
    const count = handle.read(buffer.subarray(read), { at: offset + read })
    if (count <= 0) break
    read += count
  }
  return read === size ? buffer : buffer.slice(0, read)
}

function readCString(
  buffer: Uint8Array,
  start: number,
  length: number,
): string {
  let end = start
  const limit = start + length
  while (end < limit && buffer[end] !== 0) end += 1
  return decoder.decode(buffer.subarray(start, end))
}

function parsePaxPath(data: Uint8Array): string | null {
  let value: string | null = null
  const text = decoder.decode(data)
  for (const line of text.split('\n')) {
    const space = line.indexOf(' ')
    if (space < 0) continue
    const record = line.slice(space + 1)
    const eq = record.indexOf('=')
    if (eq < 0) continue
    if (record.slice(0, eq) === 'path') {
      value = record.slice(eq + 1)
    }
  }
  return value
}

function parseTarIndex(
  handle: FileSystemSyncAccessHandle,
): Map<string, TarEntry> {
  const entries = new Map<string, TarEntry>()
  const totalSize = handle.getSize()
  const header = new Uint8Array(512)
  let offset = 0
  let nextLongName: string | null = null
  let nextPaxPath: string | null = null

  while (offset + 512 <= totalSize) {
    const read = handle.read(header, { at: offset })
    if (read < 512) break
    let empty = true
    for (let index = 0; index < 512; index += 1) {
      if (header[index] !== 0) {
        empty = false
        break
      }
    }
    if (empty) break

    const rawName = readCString(header, 0, 100)
    const sizeField = readCString(header, 124, 12).trim()
    const fileSize = sizeField ? parseInt(sizeField, 8) || 0 : 0
    const type = String.fromCharCode(header[156] || 0x30)
    const prefix = readCString(header, 345, 155)
    const dataOffset = offset + 512

    if (type === 'x' || type === 'g') {
      if (type === 'x' && fileSize > 0) {
        const pax = readBytes(handle, dataOffset, Math.min(fileSize, 64 * 1024))
        const path = parsePaxPath(pax)
        if (path) nextPaxPath = path
      }
    } else if (type === 'L') {
      if (fileSize > 0) {
        nextLongName = decoder
          .decode(readBytes(handle, dataOffset, Math.min(fileSize, 4096)))
          .replace(/\0+$/g, '')
      }
    } else if (type === '0' || type === '\0') {
      const raw = nextPaxPath ?? nextLongName ?? (prefix ? `${prefix}/${rawName}` : rawName)
      const name = raw.replace(/^\.\//, '').replace(/^\/+/, '')
      if (name.endsWith('.gph')) {
        entries.set(name, { offset: dataOffset, size: fileSize })
      }
      nextPaxPath = null
      nextLongName = null
    } else {
      nextPaxPath = null
      nextLongName = null
    }

    offset = dataOffset + Math.ceil(fileSize / 512) * 512
  }
  return entries
}

function closeCurrent(): void {
  engine = null
  const handle = syncHandle
  syncHandle = null
  if (handle) {
    try {
      handle.close()
    } catch {
      // El worker se reinicia al cambiar de paquete.
    }
  }
}

async function loadPack(fileName: string): Promise<void> {
  closeCurrent()
  const root = await navigator.storage.getDirectory()
  const dir = await root.getDirectoryHandle(ROUTE_PACKS_OPFS_DIR, {
    create: false,
  })
  const fileHandle = await dir.getFileHandle(fileName, { create: false })
  const handle = await fileHandle.createSyncAccessHandle()
  syncHandle = handle
  const entries = parseTarIndex(handle)
  if (entries.size === 0) {
    closeCurrent()
    throw new Error('El paquete de teselas no contiene teselas Valhalla.')
  }

  const source = {
    get(path: string): Uint8Array | undefined {
      const entry = entries.get(path)
      if (!entry) return undefined
      return readBytes(handle, entry.offset, entry.size)
    },
  }
  const loaded = (await loadValhalla({
    tiles: source,
    wasmUrl,
  })) as unknown as WorkerEngine
  engine = loaded
}

scope.onmessage = (event: MessageEvent) => {
  const data = event.data as
    | { type: 'load'; fileName: string }
    | { type: 'route'; id: number; request: unknown }
    | { type: 'close' }

  if (!data || typeof data !== 'object') return

  if (data.type === 'load') {
    void loadPack(data.fileName)
      .then(() => scope.postMessage({ type: 'ready' }))
      .catch((error: unknown) => {
        closeCurrent()
        scope.postMessage({
          type: 'loadError',
          message:
            error instanceof Error ? error.message : String(error ?? 'Error'),
        })
      })
    return
  }

  if (data.type === 'route') {
    try {
      if (!engine) throw new Error('Motor local no cargado')
      const response = engine.route(JSON.stringify(data.request))
      scope.postMessage({ type: 'routeResult', id: data.id, response })
    } catch (error: unknown) {
      const detail = error as {
        code?: unknown
        status?: unknown
        message?: unknown
      }
      scope.postMessage({
        type: 'routeError',
        id: data.id,
        code: typeof detail?.code === 'number' ? detail.code : undefined,
        status: typeof detail?.status === 'number' ? detail.status : undefined,
        message:
          typeof detail?.message === 'string'
            ? detail.message
            : String(error ?? 'Error'),
      })
    }
    return
  }

  if (data.type === 'close') {
    closeCurrent()
  }
}
