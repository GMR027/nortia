import { BrowserSpeechProvider } from './BrowserSpeechProvider'
import type {
  TTSProvider,
  TTSSpeakOptions,
  TTSProgress,
  TTSVoice,
} from './TTSProvider'
import { VOICE_OPTIONS } from './voiceSettings'
import type {
  PiperWorkerRequest,
  PiperWorkerResponse,
} from './piperProtocol'

function clamp(value: number | undefined, min: number, max: number, fallback: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

type PendingRequest = {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  onProgress?: (progress: TTSProgress) => void
}

type PiperRequestInput =
  | { type: 'speak'; text: string; voiceId: string }
  | { type: 'download'; voiceId: string }
  | { type: 'remove'; voiceId: string }
  | { type: 'stored' }

export function isPiperSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof WebAssembly !== 'undefined' &&
    Boolean(navigator.storage && 'getDirectory' in navigator.storage)
  )
}

/**
 * Piper local en un Web Worker. Los modelos viven en OPFS y los WASM se
 * sirven desde la propia app, así que después de la primera descarga no
 * necesita Internet.
 */
export class PiperProvider implements TTSProvider {
  readonly kind = 'piper' as const
  readonly supported: boolean

  private readonly fallback = new BrowserSpeechProvider()
  private worker: Worker | null = null
  private workerBroken = false
  private requestId = 0
  private activeSpeakId: number | null = null
  private audio: HTMLAudioElement | null = null
  private audioUrl: string | null = null
  private storedSet: Set<string> | null = null
  private pending = new Map<number, PendingRequest>()

  constructor() {
    this.supported = isPiperSupported() || this.fallback.supported
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker
    if (this.workerBroken || !isPiperSupported()) {
      throw new Error('piper_unsupported')
    }

    const worker = new Worker(new URL('./piper.worker.ts', import.meta.url), {
      type: 'module',
    })

    worker.onmessage = (event: MessageEvent<PiperWorkerResponse>) => {
      this.handleMessage(event.data)
    }
    worker.onerror = () => {
      this.workerBroken = true
      for (const pending of this.pending.values()) {
        pending.reject(new Error('piper_worker_error'))
      }
      this.pending.clear()
      worker.terminate()
      this.worker = null
    }

    this.worker = worker
    return worker
  }

  private handleMessage(message: PiperWorkerResponse) {
    const pending = this.pending.get(message.id)
    if (!pending) return

    if (message.type === 'progress') {
      pending.onProgress?.({ loaded: message.loaded, total: message.total })
      return
    }

    this.pending.delete(message.id)

    if (message.type === 'error') {
      pending.reject(new Error(message.code))
      return
    }

    if (message.type === 'result') {
      pending.resolve(message.audio)
      return
    }

    if (message.type === 'stored') {
      pending.resolve(message.voiceIds)
      return
    }

    pending.resolve(undefined)
  }

  private send<T>(
    request: PiperRequestInput,
    onProgress?: (progress: TTSProgress) => void,
  ): { id: number; promise: Promise<T> } {
    const worker = this.ensureWorker()
    const id = this.requestId + 1
    this.requestId = id

    const promise = new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        onProgress,
      })
      worker.postMessage({ ...request, id } as PiperWorkerRequest)
    })

    return { id, promise }
  }

  private async stored(): Promise<Set<string>> {
    if (this.storedSet) return this.storedSet
    const voiceIds = await this.send<string[]>({ type: 'stored' }).promise
    this.storedSet = new Set(voiceIds)
    return this.storedSet
  }

  private async play(
    audioBlob: Blob,
    volume: number,
    rate: number,
    signal?: AbortSignal,
  ): Promise<void> {
    if (signal?.aborted) throw new Error('cancelled')

    const url = URL.createObjectURL(audioBlob)
    const audio = new Audio(url)
    this.audio = audio
    this.audioUrl = url
    audio.volume = volume
    audio.playbackRate = rate
    audio.preservesPitch = true

    const onAbort = () => {
      audio.pause()
      audio.currentTime = 0
    }
    signal?.addEventListener('abort', onAbort, { once: true })

    try {
      await new Promise<void>((resolve, reject) => {
        audio.onended = () => resolve()
        audio.onerror = () => reject(new Error('audio_failed'))
        void audio.play().catch(reject)
      })
    } finally {
      signal?.removeEventListener('abort', onAbort)
      audio.pause()
      audio.removeAttribute('src')
      URL.revokeObjectURL(url)
      if (this.audio === audio) this.audio = null
      if (this.audioUrl === url) this.audioUrl = null
    }
  }

  async speak(text: string, options: TTSSpeakOptions): Promise<void> {
    if (!isPiperSupported() || this.workerBroken) {
      return this.fallback.speak(text, options)
    }

    try {
      const stored = await this.stored()
      if (!stored.has(options.voiceId)) {
        return this.fallback.speak(text, options)
      }

      this.stop()

      const request = this.send<Blob>({
        type: 'speak',
        text,
        voiceId: options.voiceId,
      })
      this.activeSpeakId = request.id

      const audio = await request.promise
      if (this.activeSpeakId !== request.id) return

      await this.play(
        audio,
        clamp(options.volume, 0, 1, 0.9),
        clamp(options.rate, 0.7, 1.3, 1),
        options.signal,
      )
    } catch (error) {
      if (error instanceof Error && error.message === 'voice_missing') {
        return this.fallback.speak(text, options)
      }
      throw error
    } finally {
      this.activeSpeakId = null
    }
  }

  stop(): void {
    this.fallback.stop()

    if (this.activeSpeakId !== null && this.worker) {
      this.worker.postMessage({
        type: 'cancel',
        id: this.activeSpeakId,
      } satisfies PiperWorkerRequest)
      const pending = this.pending.get(this.activeSpeakId)
      pending?.reject(new Error('cancelled'))
      this.pending.delete(this.activeSpeakId)
      this.activeSpeakId = null
    }

    if (this.audio) {
      this.audio.pause()
      this.audio.removeAttribute('src')
      this.audio = null
    }

    if (this.audioUrl) {
      URL.revokeObjectURL(this.audioUrl)
      this.audioUrl = null
    }
  }

  async listVoices(): Promise<TTSVoice[]> {
    if (!isPiperSupported() || this.workerBroken) {
      return this.fallback.listVoices()
    }

    const stored = await this.stored()
    return VOICE_OPTIONS.map((option) => ({
      ...option,
      downloaded: stored.has(option.modelId),
    }))
  }

  async prepareVoice(
    modelId: string,
    onProgress?: (progress: TTSProgress) => void,
  ): Promise<void> {
    const request = this.send<void>(
      { type: 'download', voiceId: modelId },
      onProgress,
    )
    await request.promise
    const stored = new Set(this.storedSet ?? [])
    stored.add(modelId)
    this.storedSet = stored
  }

  async removeVoice(modelId: string): Promise<void> {
    const request = this.send<void>({ type: 'remove', voiceId: modelId })
    await request.promise
    const stored = new Set(this.storedSet ?? [])
    stored.delete(modelId)
    this.storedSet = stored
  }
}
