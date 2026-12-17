export type Tier = 'quick' | 'standard' | 'complex' | 'deep'

/** The model a thread was started on, kept for the life of the thread. */
export type Pin = {
  tier: Tier
  /** The session's own model when the pin was made: a change means `/model`. */
  sessionModel: string
  firstPrompt: string
  /** The person answered "Don't ask again" in this thread. */
  isQuiet: boolean
}

declare module 'claude-code' {
  interface PluginState {
    metaskills: { pin: Pin | null }
  }
}
