import * as tts from '@mintplex-labs/piper-tts-web'
import type {
  PiperWorkerRequest,
  PiperWorkerResponse,
} from './piperProtocol'

const scope = self as unknown as {
  postMessage: (message: PiperWorkerResponse) => void
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<PiperWorkerRequest>) => void,
  ) => void
  location: Location
}

const base = new URL(import.meta.env.BASE_URL, scope.location.origin)
const piperAsset = (file: string) => new URL(`piper/${file}`, base).href

const wasmPaths = {
  onnxWasm: new URL('piper/ort/', base).href,
  piperData: piperAsset('piper_phonemize.data'),
  piperWasm: piperAsset('piper_phonemize.wasm'),
}

let session: tts.TtsSession | null = null
const cancelled = new Set<number>()

const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms))

type StorageWithDirectory = StorageManager & {
  getDirectory?: () => Promise<FileSystemDirectoryHandle>
}

async function fileExists(name: string): Promise<boolean> {
  const storage = navigator.storage as StorageWithDirectory
  if (!storage.getDirectory) return false

  try {
    const root = await storage.getDirectory()
    const directory = await root.getDirectoryHandle('piper', { create: true })
    await directory.getFileHandle(name)
    return true
  } catch {
    return false
  }
}

async function waitForModelFiles(voiceId: string): Promise<void> {
  const path = tts.PATH_MAP[voiceId]
  if (!path) throw new Error('voice_unknown')

  const fileName = path.split('/').at(-1)
  if (!fileName) throw new Error('voice_unknown')

  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (
      (await fileExists(fileName)) &&
      (await fileExists(`${fileName}.json`))
    ) {
      return
    }
    await delay(250)
  }

  throw new Error('download_incomplete')
}

async function ensureSession(voiceId: string) {
  const stored = await tts.stored()
  if (!stored.includes(voiceId as tts.VoiceId)) {
    throw new Error('voice_missing')
  }

  if (!session) {
    session = await tts.TtsSession.create({
      voiceId: voiceId as tts.VoiceId,
      wasmPaths,
    })
    return session
  }

  if (session.voiceId !== voiceId) {
    session.voiceId = voiceId as tts.VoiceId
    await session.init()
  }

  return session
}

function errorCode(message: string): string {
  if (message === 'voice_missing') return 'voice_missing'
  if (message === 'download_incomplete') return 'download_incomplete'
  return 'piper_error'
}

async function handle(request: PiperWorkerRequest) {
  if (request.type === 'cancel') {
    cancelled.add(request.id)
    return
  }

  if (request.type === 'stored') {
    try {
      const voiceIds = await tts.stored()
      scope.postMessage({ type: 'stored', id: request.id, voiceIds })
    } catch (error) {
      scope.postMessage({
        type: 'error',
        id: request.id,
        code: 'stored_error',
        message: error instanceof Error ? error.message : String(error),
      })
    }
    return
  }

  if (request.type === 'download') {
    try {
      await tts.download(request.voiceId as tts.VoiceId, (progress) => {
        scope.postMessage({
          type: 'progress',
          id: request.id,
          loaded: progress.loaded,
          total: progress.total,
        })
      })
      await waitForModelFiles(request.voiceId)
      scope.postMessage({ type: 'done', id: request.id })
    } catch (error) {
      scope.postMessage({
        type: 'error',
        id: request.id,
        code: 'download_error',
        message: error instanceof Error ? error.message : String(error),
      })
    }
    return
  }

  if (request.type === 'remove') {
    try {
      await tts.remove(request.voiceId as tts.VoiceId)
      scope.postMessage({ type: 'done', id: request.id })
    } catch (error) {
      scope.postMessage({
        type: 'error',
        id: request.id,
        code: 'remove_error',
        message: error instanceof Error ? error.message : String(error),
      })
    }
    return
  }

  try {
    if (cancelled.has(request.id)) return

    const current = await ensureSession(request.voiceId)
    const audio = await current.predict(request.text)

    if (cancelled.has(request.id)) return
    scope.postMessage({ type: 'result', id: request.id, audio })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    scope.postMessage({
      type: 'error',
      id: request.id,
      code: errorCode(message),
      message,
    })
  }
}

scope.addEventListener('message', (event) => {
  void handle(event.data)
})
