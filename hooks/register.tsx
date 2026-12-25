import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { View } from '../types'
import { dayOf, merge, promptOf, replyOf, searchWords, timeOf } from './prompts'
import type { Prompt } from './prompts'

const PANE = 'my-prompts'
const TITLE = 'My prompts'
const CHUNK = 4 * 1024 * 1024
/** What find-mac.js exits with where macOS doesn't allow it to press keys. */
const NOT_ALLOWED = 3
const START: View = { rev: 0, filter: '', openId: '', saved: [] }

const view = atom({ plugin: 'my-prompts', key: 'view' } as const, START, { shape: 'view-5' })

let path = ''
let offset = 0
let prompts: Prompt[] = []
/** Each reply's names, with the time of the prompt it answers. */
let replies = new Map<string, number>()
/** What Claude wrote, to tell whether a prompt's words are only in that prompt. */
let replyTexts: string[] = []
let lastAt = 0
let running: Promise<void> | undefined
let jumping = false

/** Reads what the chat's log gained since the last time. */
async function readNew($: EngineInterface): Promise<void> {
  const { transcriptPath } = await $.session.info()
  if (!transcriptPath) return
  // A new chat has no log until its first prompt.
  const size = (await $.fs.stat(transcriptPath).catch(() => undefined))?.size ?? 0
  const isNew = transcriptPath !== path || size < offset
  if (isNew) {
    path = transcriptPath
    offset = 0
    prompts = []
    replies = new Map()
    replyTexts = []
    lastAt = 0
  }
  const found: Prompt[] = []
  while (offset < size) {
    const length = Math.min(CHUNK, size - offset)
    const text = await $.fs.read(path, { offset, length })
    const end = text.lastIndexOf('\n') + 1
    if (end === 0) {
      // A line still being written waits; one longer than a chunk is passed.
      if (length < CHUNK) break
      offset += length
      continue
    }
    const whole = text.slice(0, end)
    for (const line of whole.split('\n')) {
      const prompt = promptOf(line)
      if (prompt) {
        found.push(prompt)
        lastAt = prompt.at
        continue
      }
      const reply = replyOf(line)
      if (!reply) continue
      if (reply.text) replyTexts.push(reply.text.toLowerCase())
      if (lastAt) for (const id of reply.ids) replies.set(id, lastAt)
    }
    offset += new TextEncoder().encode(whole).length
  }
  prompts = merge(prompts, found)
  // Pins from any chat: a fork keeps its prompts' times, so it keeps their pins.
  const saved = await $.store.keys()
  // Redraw only for a change: this runs every few seconds.
  if (!isNew && found.length === 0 && String(saved) === String((await read($, view)).saved)) return
  await update($, view, v => ({ ...v, saved, rev: v.rev + 1 }))
}

function refresh($: EngineInterface): Promise<void> {
  running ??= readNew($).finally(() => {
    running = undefined
  })
  return running
}

/** Presses the search keys for the person. 0 once they were sent, NOT_ALLOWED where macOS refused, else anything. */
async function pressKeys($: EngineInterface, platform: string | undefined, hasMacJump: boolean): Promise<number | undefined> {
  try {
    if (platform === 'macos' && hasMacJump) {
      const ran = await $.process.run(['/usr/bin/osascript', '-l', 'JavaScript', `${$.plugin.root}/hooks/find-mac.js`], { timeoutMs: 10_000 })
      return ran.exitCode
    }
    if (platform !== 'linux' || !(await $.env.get('XDG_SESSION_TYPE'))) return // No desktop to ask.
    const env = await $.process.hookEnv() // Names the folder the permission is kept in.
    const ran = await $.process.run(['python3', `${$.plugin.root}/hooks/find.py`], { env, timeoutMs: 120_000 })
    return ran.exitCode === 0 ? 0 : 1
  } catch {
    return
  }
}

function isRepeated(words: string): boolean {
  const want = words.toLowerCase()
  return [...prompts.map(p => p.text.toLowerCase()), ...replyTexts].filter(text => text.includes(want)).length > 1
}

async function scrollTo($: EngineInterface, prompt: Prompt, surface: any): Promise<void> {
  // First of all, and never on the clock: the chat moves only while the person's own click is answered.
  const { deny } = await $.ui.scroll({ to: { requestId: prompt.id }, block: 'start' }).catch(() => ({ deny: 'failed' }))
  await update($, view, v => ({ ...v, openId: prompt.id }))
  if (!deny) return
  const isCopied = !prompt.hasNoText && (await $.ui.copy({ text: searchWords(prompt.text), surface })).isCopied
  $.ui.toast(`Could not scroll to that prompt${isCopied ? ', so its first words are copied' : ''}. Scrolling may need fullscreen mode.`)
}

async function jump($: EngineInterface, prompt: Prompt, surface: any, hasMacJump: boolean): Promise<void> {
  if (surface === 'terminal' || surface === 'vscode') return scrollTo($, prompt, surface)
  // The desktop app lets no plugin scroll the chat, but its own search does.
  const isDesktop = surface === 'desktop'
  if (isDesktop && jumping) return // A double click is one jump.
  await update($, view, v => ({ ...v, openId: prompt.id }))
  if (prompt.hasNoText) return void $.ui.toast('This prompt has no text to search for.')
  const words = searchWords(prompt.text)
  const { isCopied } = await $.ui.copy({ text: words, surface })
  if (!isCopied) return void $.ui.toast('Could not copy that prompt.')
  // The keys go to this computer, where a click on a phone has nothing to search.
  if (!isDesktop) return void $.ui.toast('Copied the first words of that prompt.')
  const { platform } = await $.session.info()
  jumping = true
  // A press gets 10 seconds; the person may take longer to answer the desktop's question.
  $.clock.after(0, async () => {
    const code = await pressKeys($, platform, hasMacJump)
    jumping = false
    const warning = isRepeated(words) ? 'Those words are in this chat more than once, so the search may stop at another message.' : ''
    if (code === 0) return void (warning && $.ui.toast(warning))
    const key = platform === 'macos' ? 'Cmd' : 'Ctrl'
    const hint = code === NOT_ALLOWED ? ' To make this one click, allow Claude under Accessibility.' : ''
    $.ui.toast(`Copied. Press ${key}+F, then ${key}+V to jump to it.${hint}${warning && ` ${warning}`}`)
  })
}

/** Saves or forgets a prompt's time (its pin), or `circles`. */
async function toggle($: EngineInterface, key: string): Promise<void> {
  if ((await $.store.get(key)) === undefined) await $.store.set(key, true)
  else await $.store.delete(key)
  const saved = await $.store.keys()
  await update($, view, v => ({ ...v, saved }))
}

/** The time of the prompt a reply's row in the chat answers. The row's id holds one of the reply's names. */
const promptAtOf = (rowId: string) => [...replies].find(([id]) => rowId.includes(id))?.[1]

async function pinFromReply($: EngineInterface, rowId: string): Promise<void> {
  await refresh($)
  const at = promptAtOf(rowId)
  const prompt = prompts.find(p => p.at === at)
  if (!prompt) return void $.ui.toast('Could not tell which prompt that reply answers.')
  await toggle($, String(prompt.at))
  const { saved } = await read($, view)
  $.ui.toast(`${saved.includes(String(prompt.at)) ? 'Pinned' : 'Unpinned'}: ${searchWords(prompt.text)}`)
}

export const register: Register = (on, options) => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'prompts', description: 'Show the prompts you sent in this chat', immediate: true })
    void $.ui.open({ id: PANE, title: TITLE })
    void refresh($)
    $.clock.every(3000, () => refresh($))
    return next(e)
  })

  on('command.run', { command: 'prompts' }, async $ => {
    await refresh($)
    await $.ui.open({ id: PANE, title: TITLE })
    // Display only: Claude is never sent this line.
    return { text: `${prompts.length} prompts in the My prompts panel.`, isTextDisplayOnly: true }
  })

  on('ui.render', { component: 'ContextMenu' }, async ($, e, next) => {
    const { row } = e.props
    if (row?.component !== 'AssistantMessage') return next(e)
    const { Button } = $.ui.resolve(e)
    const at = promptAtOf(row.requestId)
    const isPinned = (await read($, view)).saved.includes(String(at))
    return (
      <Button key="pin" onPress={() => pinFromReply($, row.requestId)}>
        {isPinned ? 'Unpin in My prompts' : 'Pin in My prompts'}
      </Button>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Input } = $.ui.resolve(e)
    const v = await read($, view)
    const hasCircles = v.saved.includes('circles')
    const want = v.filter.trim().toLowerCase()
    const shown = prompts.filter(p => p.text.toLowerCase().includes(want)).reverse()
    const days = [...new Set(shown.map(p => dayOf(p.at)))]
    const setFilter = (filter: string) => void update($, view, o => ({ ...o, filter }))

    return (
      <Box flexDirection="column" gap={1}>
        <Input key="filter" placeholder="Search your prompts" value={v.filter} onInput={setFilter} onSubmit={setFilter} />
        <Text dimColor size="footnote">
          {want ? `${shown.length} of ${prompts.length} prompts` : `${prompts.length} prompts, newest first`}. Click one to jump to it.
        </Text>
        <Button key="circles" plain onPress={() => toggle($, 'circles')}>
          <Text dimColor size="footnote">
            {hasCircles ? 'Hide ○' : 'Show ○ for pinning'}
          </Text>
        </Button>
        {days.map(day => (
          <Box flexDirection="column">
            <Text weight="semibold">{day}</Text>
            {shown
              .filter(p => dayOf(p.at) === day)
              .map(p => {
                const words = p.text.replace(/\s+/g, ' ')
                const line = words.length > 90 ? `${words.slice(0, 89)}…` : words
                const label = `${timeOf(p.at)} ${line}`
                const isPinned = v.saved.includes(String(p.at))
                return (
                  <Box flexDirection="row" gap={1}>
                    {(isPinned || hasCircles) && (
                      <Button key={`pin:${p.id}`} label={`${isPinned ? 'Unpin' : 'Pin'} ${label}`} plain onPress={() => toggle($, String(p.at))}>
                        <Text dimColor={!isPinned}>{isPinned ? '📌' : '○'}</Text>
                      </Button>
                    )}
                    <Button key={`jump:${p.id}`} label={label} plain onPress={() => jump($, p, e.surface, options.macJump === true)}>
                      <Box flexDirection="row" gap={1}>
                        <Text dimColor tabular>
                          {timeOf(p.at)}
                        </Text>
                        <Text weight={isPinned ? 'bold' : p.id === v.openId ? 'semibold' : 'regular'}>{line}</Text>
                      </Box>
                    </Button>
                  </Box>
                )
              })}
          </Box>
        ))}
      </Box>
    )
  })
}
