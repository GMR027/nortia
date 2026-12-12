export type PiperWorkerRequest =
  | { type: 'speak'; id: number; text: string; voiceId: string }
  | { type: 'download'; id: number; voiceId: string }
  | { type: 'remove'; id: number; voiceId: string }
  | { type: 'stored'; id: number }
  | { type: 'cancel'; id: number }

export type PiperWorkerResponse =
  | { type: 'result'; id: number; audio: Blob }
  | { type: 'stored'; id: number; voiceIds: string[] }
  | { type: 'done'; id: number }
  | { type: 'progress'; id: number; loaded: number; total: number }
  | { type: 'error'; id: number; message: string; code: string }
