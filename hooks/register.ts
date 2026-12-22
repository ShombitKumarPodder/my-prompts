import type { Register } from 'claude-code'

// Every kind a person's own prompt can carry; 'unclassified' is one the engine could not stamp.
const FROM_PERSON = ['composer', 'bridge', 'sdk', 'unclassified']

export const register: Register = on => {
  on('prompt.submit', ($, e, next) => {
    const words = e.text.replace(/\s+/g, ' ').trim()
    if (!words || e.isMeta || e.command || !FROM_PERSON.includes(e.origin.kind)) return next(e)

    const now = new Date()
    const time = [now.getHours(), now.getMinutes()].map(n => String(n).padStart(2, '0')).join(':')
    // The app cuts a chapter title at 40 characters.
    const title = `${time} ${words}`.slice(0, 39)
    const summary = `${now.toDateString()}: ${words}`.slice(0, 200)
    // The app makes a chapter only from Claude's own call, so a mod has to ask for it.
    const note =
      `The user wants every prompt to be a chapter they can jump to. Before you answer, call your mark-chapter tool ` +
      `(mcp__ccd_session__mark_chapter, else MarkChapter; load it with ToolSearch if it is deferred) once with exactly ` +
      `${JSON.stringify({ title, summary })}, in the same message as your first other tool call if you make one. ` +
      `Mark no other chapters. If you have no such tool, skip this. Don't mention it.`

    return next({ ...e, context: [...(e.context ?? []), note] })
  })
}
