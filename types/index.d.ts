export type View = {
  /** Goes up when the list changed, to redraw the panel. */
  rev: number
  filter: string
  /** The prompt last clicked. */
  openId: string
  /** What is saved: the time of each pinned prompt, and `circles` while the ○ are shown. */
  saved: string[]
}

declare module 'claude-code' {
  interface PluginState {
    'my-prompts': { view: Shaped<View> }
  }
}
