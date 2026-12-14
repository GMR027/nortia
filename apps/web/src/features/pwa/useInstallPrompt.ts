import { useEffect, useState } from 'react'

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{
    outcome: 'accepted' | 'dismissed'
    platform: string
  }>
}

type InstallState = {
  canInstall: boolean
  installed: boolean
}

let promptEvent: BeforeInstallPromptEvent | null = null
let installed = false
let initialized = false
const listeners = new Set<() => void>()

function snapshot(): InstallState {
  return {
    canInstall: Boolean(promptEvent) && !installed,
    installed,
  }
}

function emit(): void {
  for (const listener of listeners) listener()
}

function initInstallPrompt(): void {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  const standalone = window.matchMedia('(display-mode: standalone)')
  if (standalone.matches) installed = true

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    promptEvent = event as BeforeInstallPromptEvent
    emit()
  })

  window.addEventListener('appinstalled', () => {
    promptEvent = null
    installed = true
    emit()
  })

  standalone.addEventListener?.('change', (event) => {
    if (!event.matches) return
    promptEvent = null
    installed = true
    emit()
  })
}

export { initInstallPrompt }

export function useInstallPrompt() {
  initInstallPrompt()
  const [state, setState] = useState<InstallState>(() => snapshot())

  useEffect(() => {
    const update = () => setState(snapshot())
    listeners.add(update)
    update()
    return () => {
      listeners.delete(update)
    }
  }, [])

  const promptInstall = async (): Promise<
    'accepted' | 'dismissed' | 'unavailable'
  > => {
    if (!promptEvent) return 'unavailable'

    await promptEvent.prompt()
    const choice = await promptEvent.userChoice
    promptEvent = null
    if (choice.outcome === 'accepted') installed = true
    emit()
    return choice.outcome
  }

  return {
    canInstall: state.canInstall,
    installed: state.installed,
    promptInstall,
  }
}
