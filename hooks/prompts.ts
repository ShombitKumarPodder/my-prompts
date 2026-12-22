export type Prompt = { id: string; at: number; text: string }

/** One line of the chat's log, as the prompt it holds, or undefined. */
export function promptOf(line: string): Prompt | undefined {
  // Cheap checks first: most lines are replies and tool results.
  const isQueued = line.includes('"type":"queued_command"')
  if (!isQueued && (!line.includes('"type":"user"') || line.includes('"tool_use_id":"'))) return
  let row: any
  try {
    row = JSON.parse(line)
  } catch {
    return
  }
  // A message sent while Claude works is kept as an attachment, not a user row.
  const sent = isQueued ? row.attachment : row
  if (!sent || (isQueued ? sent.type !== 'queued_command' : row.type !== 'user')) return
  if (sent.isMeta || row.isSidechain || row.isCompactSummary) return
  // Notifications, plugins, helper agents and other sessions are stamped otherwise.
  if (sent.origin ? sent.origin.kind !== 'human' : isQueued) return
  const at = Date.parse(row.timestamp ?? '')
  if (Number.isNaN(at) || !row.uuid) return

  const content = isQueued ? sent.prompt : row.message?.content
  const raw: string =
    typeof content === 'string'
      ? content
      : (content ?? [])
          .filter((b: any) => b?.type === 'text')
          .map((b: any) => b.text)
          .join('\n')

  const command = /<command-name>(.*?)<\/command-name>/.exec(raw)
  if (command) {
    const args = /<command-args>([\s\S]*?)<\/command-args>/.exec(raw)?.[1] ?? ''
    return { id: row.uuid, at, text: `/${command[1]!.replace(/^\//, '')} ${args}`.trim() }
  }

  const text = raw
    .replace(/<(system-reminder|artifact-view-context|agent-message|task-notification|local-command-\w+|bash-\w+)\b[\s\S]*?<\/\1[^>]*>/g, '')
    .replace(/<artifact-content-authored-by-others\/>/g, '')
    .trim()
  if (!text || /^(Tool loaded\.$|\[Request interrupted|Caveat:|Base directory for)/.test(text)) return

  return { id: row.uuid, at, text }
}

/** The names a line of Claude's reply goes by: its own and its message's. */
export function replyIdsOf(line: string): string[] {
  if (!line.includes('"type":"assistant"')) return []
  try {
    const row = JSON.parse(line)
    return row.type === 'assistant' && !row.isSidechain ? [row.uuid, row.message?.id].filter(Boolean) : []
  } catch {
    return []
  }
}

/** Adds the new prompts, leaving out a second copy of one already there. */
export function merge(list: readonly Prompt[], more: readonly Prompt[]): Prompt[] {
  const all = new Map([...list, ...more].map(p => [`${p.at} ${p.text}`, p]))
  return [...all.values()].sort((a, b) => a.at - b.at)
}

export const dayOf = (at: number) => new Date(at).toDateString()

export function timeOf(at: number): string {
  const d = new Date(at)
  return [d.getHours(), d.getMinutes()].map(n => String(n).padStart(2, '0')).join(':')
}

/** The words to paste in the app's search: a piece of one line, whole words. */
export function searchWords(text: string): string {
  const line = text.split('\n')[0]!.trim()
  return line.length > 60 ? line.slice(0, 60).replace(/\s+\S*$/, '') : line
}
