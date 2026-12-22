export type View = {
  /** Goes up when the list changed, to redraw the panel. */
  rev: number
  filter: string
  /** The prompt last clicked. */
  openId: string
  /** The times of the pinned prompts. */
  pins: number[]
}

declare module 'claude-code' {
  interface PluginState {
    'my-prompts': { view: Shaped<View> }
  }
}
