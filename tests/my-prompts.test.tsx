import { expect, mock, test } from 'claude-code/testing'

import { searchWords } from '../hooks/prompts'
import { register } from '../hooks/register'

const line = (o: object) => JSON.stringify({ type: 'user', ...o }) + '\n'
const ask = (uuid: string, minute: string, content: string | object[], more = {}) =>
  line({ uuid, timestamp: `2026-12-22T10:${minute}:00.000Z`, origin: { kind: 'human' }, message: { role: 'user', content }, ...more })

const LONG = 'please tell me about India and how open models could change who gets to use AI\nsecond line'
const LOG =
  ask('u1', '01', 'tell me about India — चाय ☕') +
  line({ uuid: 't1', timestamp: '2026-12-22T10:02:00.000Z', message: { content: [{ type: 'tool_result', tool_use_id: 'x', content: 'no' }] } }) +
  ask('n1', '03', 'a helper finished', { origin: { kind: 'task-notification' } }) +
  ask('m1', '04', 'hidden note', { isMeta: true }) +
  ask('b1', '04', '<bash-input>claude plugin install</bash-input><bash-stdout>command not found</bash-stdout><bash-stderr></bash-stderr>') +
  ask('u2', '05', LONG) +
  ask('u2b', '05', LONG) +
  line({ uuid: 'c1', timestamp: '2026-12-22T10:06:00.000Z', message: { content: '<command-name>/model</command-name><command-args>opus</command-args>' } })

const FIRST_WORDS = 'please tell me about India and how open models could change'

const IMAGE = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'x' } }
const IMAGES =
  ask('i1', '10', [IMAGE]) +
  ask('i2', '11', [IMAGE, { type: 'text', text: '<system-reminder>not typed</system-reminder>' }]) +
  ask('d1', '12', [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'x' } }]) +
  ask('w1', '13', [IMAGE, { type: 'text', text: 'what is in this picture?' }]) +
  ask('typed', '14', '[image]') +
  JSON.stringify({ type: 'attachment', uuid: 'iq', timestamp: '2026-12-22T10:15:00.000Z', attachment: { type: 'queued_command', prompt: [IMAGE], origin: { kind: 'human' } } }) + '\n'

const PANE = {
  plugin: 'my-prompts',
  component: 'Pane',
  requestId: 'my-prompts',
  surface: 'desktop',
  props: { title: 'My prompts', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const

function engine(on: any, log: { text: string }, pins = {}, platform = 'linux') {
  mock.store(on, pins)
  const bytes = () => new TextEncoder().encode(log.text)
  on('command.register', () => ({ value: { command: 'prompts' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.info', () => ({ value: { transcriptPath: '/log.jsonl', platform } }))
  on('fs.stat', () => {
    if (!log.text) throw new Error('ENOENT')
    return { value: { kind: 'file', size: bytes().length, mtimeMs: 1, isLink: false } }
  })
  on('fs.read', (_: any, e: any) => ({
    value: new TextDecoder().decode(bytes().slice(e.offset ?? 0, (e.offset ?? 0) + (e.length ?? 1e9))),
  }))
}
/** The exit code of a helper that never gets to run. */
const FAILS = -1
/** What a click copies, runs and says. `desktop` is what Linux calls the person's, and other systems leave unset. */
function watch(on: any, exitCode = 0, desktop: string | undefined = 'wayland') {
  const clock = mock.clock(on)
  const copied: string[] = []
  const ran: string[][] = []
  const said: string[] = []
  on('ui.copy', (_: any, e: any) => {
    copied.push(e.text)
    return { value: { isCopied: true } } as any
  })
  on('ui.toast', (_: any, e: any) => {
    said.push(e.text)
    return { value: undefined } as any
  })
  on('env.get', () => ({ value: desktop }) as any)
  on('process.hookEnv', () => ({ value: { CLAUDE_PLUGIN_DATA: '/data' } }) as any)
  on('process.run', (_: any, e: any) => {
    ran.push([...e.argv, e.init?.env?.CLAUDE_PLUGIN_DATA ?? e.env?.CLAUDE_PLUGIN_DATA])
    if (exitCode === FAILS) throw new Error('timed out')
    return { value: { exitCode, stdout: '', stderr: '' } } as any
  })
  return { clock, copied, ran, said }
}
const run = ($: any) => $.command.run({ command: 'prompts', args: '' })

test('a new chat with no log yet has an empty list, and the answer stays out of requests', async ($, on) => {
  engine(on, { text: '' })
  const said: any = await run($)
  expect(said.text).toMatch(/^0 prompts/)
  expect(said.isTextDisplayOnly).toBe(true)
})

test('lists only what the person sent, and picks up a new one', async ($, on) => {
  const log = { text: LOG }
  engine(on, log)
  await run($)
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: /^3 prompts/ })).toBeTruthy()
  expect(await ui.find({ type: 'Button', text: /चाय/ })).toBeTruthy()
  expect(await ui.find({ type: 'Button', text: /\/model opus/ })).toBeTruthy()
  expect(await ui.find({ type: 'Button', text: /helper|hidden|bash|install/ })).toBeFalsy()

  log.text +=
    JSON.stringify({ type: 'attachment', uuid: 'q1', timestamp: '2026-12-22T10:09:00.000Z', attachment: { type: 'queued_command', prompt: 'sent mid-reply', origin: { kind: 'human' } } }) + '\n'
  await run($)
  expect(await ui.find({ type: 'Text', text: /^4 prompts/ })).toBeTruthy()
  expect(await ui.find({ type: 'Button', text: /sent mid-reply/ })).toBeTruthy()

  await ui.input({ key: 'filter', text: 'india' })
  expect(await ui.find({ type: 'Text', text: /^2 of 4 prompts/ })).toBeTruthy()
  await ui.unmount()
})

for (const [name, exitCode, toasts] of [
  ['a click copies the first words and presses the keys', 0, 0],
  ['a click says which keys to press when the desktop refuses', 1, 1],
] as const) {
  test(name, async ($, on) => {
    engine(on, { text: LOG })
    const { clock, copied, ran, said } = watch(on, exitCode)
    await run($)
    const ui = await $.ui.mount(PANE)
    await ui.press({ key: 'jump:u2b' })
    expect(copied).toEqual(['please tell me about India and how open models could change'])
    await clock.advance(1)
    expect(ran.length).toBe(1)
    expect(ran[0]![1]).toMatch(/hooks\/find\.py$/)
    expect(ran[0]![2]).toBe('/data')
    expect(said.length).toBe(toasts)
    await ui.unmount()
  })
}

test('a double click is one jump, and the next click jumps again', async ($, on) => {
  engine(on, { text: LOG })
  const { clock, ran } = watch(on)
  await run($)
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'jump:u2b' })
  await ui.press({ key: 'jump:u2b' })
  await clock.advance(1)
  expect(ran.length).toBe(1)
  await ui.press({ key: 'jump:u2b' })
  await clock.advance(1)
  expect(ran.length).toBe(2)
  await ui.unmount()
})

for (const [platform, desktop, runs, key] of [
  ['linux', 'wayland', 1, 'Ctrl'],
  ['windows', '', 0, 'Ctrl'],
  ['macos', '', 0, 'Cmd'],
] as const) {
  test(`on ${platform} the message says ${key}`, async ($, on) => {
    engine(on, { text: LOG }, {}, platform)
    const { clock, ran, said } = watch(on, 1, desktop)
    await run($)
    const ui = await $.ui.mount(PANE)
    await ui.press({ key: 'jump:u2b' })
    await clock.advance(1)
    expect(ran.length).toBe(runs)
    expect(said).toEqual([`Copied. Press ${key}+F, then ${key}+V to jump to it.`])
    await ui.unmount()
  })
}

test('the words to search for leave out the path of a mentioned file', () => {
  expect(searchWords('@"/Users/me/My files/plan.md"\nhttps://example.com/x')).toBe('https://example.com/x')
  expect(searchWords('@"/Users/me/plan.md" follow part A')).toBe('follow part A')
  expect(searchWords('see @"/Users/me/plan.md" and then fix the tests')).toBe('and then fix the tests')
  expect(searchWords('@"/Users/me/plan.md" @"/Users/me/b.md"')).toBe('plan.md')
  expect(searchWords('mail me@example.com about "this"\nnow')).toBe('mail me@example.com about "this"')
  expect(searchWords(LONG)).toBe(FIRST_WORDS)
})

const COPIED = 'Copied. Press Cmd+F, then Cmd+V to jump to it.'
for (const [name, exitCode, said] of [
  ['a click presses the keys', 0, []],
  ['a click that presses nothing says which keys to press', 1, [COPIED]],
  ['a click that macOS refuses says what to allow', 3, [`${COPIED} To make this one click, allow Claude under Accessibility.`]],
] as const) {
  test(`on a Mac with the switch on, ${name}`, { options: { macJump: true } }, async ($, on) => {
    engine(on, { text: LOG }, {}, 'macos')
    const seen = watch(on, exitCode, '')
    await run($)
    const ui = await $.ui.mount(PANE)
    await ui.press({ key: 'jump:u2b' })
    await seen.clock.advance(1)
    expect(seen.copied).toEqual([FIRST_WORDS])
    expect(seen.ran.length).toBe(1)
    expect(seen.ran[0]!.slice(0, 3)).toEqual(['/usr/bin/osascript', '-l', 'JavaScript'])
    expect(seen.ran[0]![3]).toMatch(/hooks\/find-mac\.js$/)
    expect(seen.ran[0]!.join(' ')).not.toMatch(/India/) // The words stay on the clipboard, out of the command.
    expect(seen.said).toEqual([...said])
    await ui.unmount()
  })
}

test('a click warns when its words are in another message too', { options: { macJump: true } }, async ($, on) => {
  const reply = JSON.stringify({ type: 'assistant', uuid: 'r', message: { id: 'm', content: [{ type: 'text', text: 'You can answer "Build It".' }] } }) + '\n'
  engine(on, { text: ask('a', '01', 'commit') + ask('b', '02', 'Build it') + reply + ask('c', '03', 'commit') + ask('d', '04', 'only here') }, {}, 'macos')
  const { clock, said } = watch(on)
  await run($)
  const ui = await $.ui.mount(PANE)
  for (const [id, count] of [['d', 0], ['a', 1], ['b', 2]] as const) {
    await ui.press({ key: `jump:${id}` })
    await clock.advance(1)
    expect(said.length).toBe(count)
  }
  expect(said[0]).toBe('Those words are in this chat more than once, so the search may stop at another message.')
  await ui.unmount()
})

test('a helper that fails to run leaves the next click working', { options: { macJump: true } }, async ($, on) => {
  engine(on, { text: LOG }, {}, 'macos')
  const { clock, ran, said } = watch(on, FAILS)
  await run($)
  const ui = await $.ui.mount(PANE)
  for (const count of [1, 2]) {
    await ui.press({ key: 'jump:u2b' })
    await clock.advance(1)
    expect(ran.length).toBe(count)
    expect(said).toEqual(Array(count).fill(COPIED))
  }
  await ui.unmount()
})

test('the switch changes nothing on Linux', { options: { macJump: true } }, async ($, on) => {
  engine(on, { text: LOG })
  const { clock, ran, said } = watch(on)
  await run($)
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'jump:u2b' })
  await clock.advance(1)
  expect(ran.map(r => r[1]!.split('/').at(-1))).toEqual(['find.py'])
  expect(said).toEqual([])
  await ui.unmount()
})

for (const [platform, surface] of [
  ['windows', 'desktop'],
  ['wsl', 'desktop'],
  ['unknown', 'desktop'],
  ['macos', 'mobile'],
  ['macos', 'terminal'],
] as const) {
  test(`the switch presses nothing on ${platform} for a click in ${surface}`, { options: { macJump: true } }, async ($, on) => {
    engine(on, { text: LOG }, {}, platform)
    const { clock, ran, said } = watch(on)
    await run($)
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'jump:u2b' })
    await clock.advance(1)
    expect(ran).toEqual([])
    expect(said.length).toBe(1)
    await ui.unmount()
  })
}

// The kit refuses every plugin's scroll, so in the first two this is a refused one.
for (const surface of ['terminal', 'vscode', 'mobile'] as const) {
  test(`a click in ${surface} starts no process: it copies the words and shows one message`, async ($, on) => {
    engine(on, { text: LOG })
    const { clock, copied, ran, said } = watch(on)
    await run($)
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'jump:u2b' })
    await clock.advance(1)
    expect(ran).toEqual([])
    expect(copied).toEqual([FIRST_WORDS])
    expect(said.length).toBe(1)
    expect(said[0]).toMatch(/copied/i)
    expect(said[0]).not.toMatch(/Ctrl|Cmd|press/i)
    await ui.unmount()
  })
}

/**
 * Clicks a prompt where the chat scrolls, and tells what the click called, in order.
 * The kit has no answer for a plugin's `$.ui.scroll`, so the plugin's hooks run on a stand-in `$`.
 */
async function clickToScroll(surface: string, id: string, scrolled: { deny?: string }) {
  const text = LOG + IMAGES
  const hooks: any = {}
  const presses: any = {}
  const calls: any[][] = []
  let kept: any
  const answers: any = {
    'session.info': async () => ({ transcriptPath: '/scroll.jsonl' }),
    'fs.stat': async () => ({ size: new TextEncoder().encode(text).length }),
    'fs.read': async () => text,
    'store.keys': async () => [],
    'state.get': async () => ({ value: kept, version: 0 }),
    'state.set': async (_: any, value: any) => {
      kept = value
      return { isSet: true, version: 1 }
    },
    'ui.resolve': () => ({
      Box: 'Box',
      Text: 'Text',
      Input: 'Input',
      Button: (props: any) => {
        presses[props.key] = props.onPress
        return null
      },
    }),
    'ui.scroll': async () => scrolled,
    'ui.copy': async () => ({ isCopied: true }),
    'clock.after': (_: number, work: () => unknown) => work(),
  }
  const noun = (name: string) =>
    new Proxy({}, {
      get: (_, verb: string) => (...args: any[]) => {
        calls.push([`${name}.${verb}`, ...args])
        return answers[`${name}.${verb}`]?.(...args)
      },
    })
  const $ = new Proxy({}, { get: (_, name: string) => noun(name) })
  ;(register as any)((event: string, where: any, hook = where) => (hooks[`${event} ${where.component ?? ''}`.trim()] = hook), {})
  await hooks['command.run']($)
  await hooks['ui.render Pane']($, { surface })
  calls.length = 0
  await presses[`jump:${id}`]()
  return { calls, did: calls.map(c => c[0]).filter(name => !name.startsWith('state.')), openId: kept?.value.openId }
}

for (const surface of ['terminal', 'vscode']) {
  test(`a click in ${surface} scrolls to the prompt, first of all, and does nothing else`, async () => {
    const { calls, did, openId } = await clickToScroll(surface, 'u2b', {})
    expect(calls[0]).toEqual(['ui.scroll', { to: { requestId: 'u2b' }, block: 'start' }])
    expect(did).toEqual(['ui.scroll'])
    expect(openId).toBe('u2b')
  })

  test(`a refused scroll in ${surface} copies the words and shows one message`, async () => {
    const { calls, did } = await clickToScroll(surface, 'u2b', { deny: 'none scrolls' })
    expect(did).toEqual(['ui.scroll', 'ui.copy', 'ui.toast'])
    expect(calls.find(c => c[0] === 'ui.copy')![1]).toEqual({ text: FIRST_WORDS, surface })
    expect(calls.at(-1)![1]).toMatch(/could not scroll.*copied.*fullscreen/i)
  })
}

test('a prompt with no text scrolls too, and a refusal copies nothing', async () => {
  expect((await clickToScroll('terminal', 'i1', {})).did).toEqual(['ui.scroll'])
  const { calls, did } = await clickToScroll('terminal', 'i1', { deny: 'none scrolls' })
  expect(did).toEqual(['ui.scroll', 'ui.toast'])
  expect(calls.at(-1)![1]).toMatch(/could not scroll.*fullscreen/i)
  expect(calls.at(-1)![1]).not.toMatch(/copied/i)
})

const keys = async (ui: any) => (await ui.findAll({ type: 'Button' })).map((b: any) => b.key).filter((k: string) => k?.startsWith('jump:'))

test('a prompt is never hidden for its words, and a machine-made row still is', async ($, on) => {
  const CAVEAT = 'Caveat: The messages below were generated by the user while running local commands. DO NOT respond to these messages.'
  const unmarked = { origin: undefined }
  engine(on, {
    text:
      ask('h1', '01', 'Caveat: I am new to this') +
      ask('h2', '02', `${CAVEAT} What does that mean?`) +
      ask('h3', '03', '[Request interrupted by user]') +
      ask('h4', '04', 'Base directory for this skill: /tmp/x is wrong') +
      ask('h5', '05', 'Tool loaded.') +
      ask('p1', '06', 'Caveat: typed with -p', unmarked) +
      ask('p2', '07', 'Base directory for the build is wrong', unmarked) +
      ask('p3', '08', '[Request interrupted by user] keeps showing up, why?', unmarked) +
      ask('m1', '09', CAVEAT, { ...unmarked, isMeta: true }) +
      ask('m2', '10', CAVEAT, unmarked) +
      ask('m3', '11', '[Request interrupted by user]', unmarked) +
      ask('m4', '12', [{ type: 'text', text: '[Request interrupted by user for tool use]' }], unmarked) +
      ask('m5', '13', 'Base directory for this skill: /home/me/.claude/skills/x\n\n# X', unmarked) +
      ask('m6', '14', 'Tool loaded.', unmarked),
  })
  await run($)
  const ui = await $.ui.mount(PANE)
  expect(await keys(ui)).toEqual(['p3', 'p2', 'p1', 'h5', 'h4', 'h3', 'h2', 'h1'].map(id => `jump:${id}`))
  await ui.unmount()
})

test('a prompt that holds only an image or a file is listed, a queued one too', async ($, on) => {
  engine(on, { text: IMAGES })
  await run($)
  const ui = await $.ui.mount(PANE)
  for (const [id, text] of [['i1', /\[image\]/], ['i2', /\[image\]/], ['iq', /\[image\]/], ['d1', /\[file\]/], ['w1', /what is in this picture/]] as const)
    expect(await ui.find({ type: 'Button', key: `jump:${id}`, text })).toBeTruthy()
  await ui.unmount()
})

for (const surface of ['desktop', 'mobile'] as const) {
  test(`a click in ${surface} on a prompt with no text only says so`, async ($, on) => {
    engine(on, { text: IMAGES })
    const { clock, copied, ran, said } = watch(on)
    await run($)
    const ui = await $.ui.mount({ ...PANE, surface })
    for (const id of ['i1', 'd1']) await ui.press({ key: `jump:${id}` })
    await clock.advance(1)
    expect(said).toEqual(Array(2).fill('This prompt has no text to search for.'))
    expect([...copied, ...ran]).toEqual([])

    await ui.press({ key: 'jump:typed' }) // The person's own word, so it can be searched for.
    expect(copied).toEqual(['[image]'])
    await ui.unmount()
  })
}

test('a pin is kept by the prompt\'s time, and the list follows the log on its own', async ($, on) => {
  const log = { text: LOG }
  const other = Date.parse('2026-12-22T10:05:00.000Z')
  engine(on, log, { [other]: true }) // Pinned earlier, in the chat this one was forked from.
  const clock = mock.clock(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Button', key: 'pin:u2b', text: /📌/ })).toBeTruthy()
  expect(await ui.find({ type: 'Button', key: 'pin:u1' })).toBeFalsy() // The circles are off until asked for.
  await ui.press({ key: 'circles' })
  expect(await ui.find({ type: 'Button', key: 'pin:u1', text: /○/ })).toBeTruthy()

  await ui.press({ key: 'pin:u1' })
  await ui.press({ key: 'pin:u2b' })
  expect(await ui.find({ type: 'Button', key: 'pin:u1', text: /📌/ })).toBeTruthy()
  expect(await ui.find({ type: 'Button', key: 'pin:u2b', text: /○/ })).toBeTruthy()

  await ui.press({ key: 'circles' })
  expect(await ui.find({ type: 'Button', key: 'pin:u2b' })).toBeFalsy()
  expect(await ui.find({ type: 'Button', key: 'pin:u1', text: /📌/ })).toBeTruthy()

  log.text += ask('u9', '20', 'sent later')
  await clock.advance(3000)
  expect(await ui.find({ type: 'Button', text: /sent later/ })).toBeTruthy()
  expect(await ui.find({ type: 'Button', key: 'pin:u1', text: /📌/ })).toBeTruthy()
  await ui.unmount()
})

test('a pin set on a reply goes to the prompt it answers', async ($, on) => {
  const reply = (uuid: string, id: string) =>
    JSON.stringify({ type: 'assistant', uuid, timestamp: '2026-12-22T10:30:00.000Z', message: { id, content: [{ type: 'text', text: 'hi' }] } }) + '\n'
  engine(on, { text: ask('a', '01', 'question A') + reply('r1', 'msg_1x') + ask('b', '02', 'question B') + reply('r2', 'msg_2x') })
  const said: string[] = []
  on('ui.toast', (_: any, e: any) => {
    said.push(e.text)
    return { value: undefined } as any
  })
  await run($)
  const pane = await $.ui.mount(PANE)
  const menu = (requestId: string, component = 'AssistantMessage') =>
    $.ui.mount({ plugin: 'my-prompts', component: 'ContextMenu', surface: 'desktop', props: { row: { component, requestId } } } as any)

  const onReply = await menu('msg_1x-0') // Named by its message.
  await onReply.press({ key: 'pin' })
  expect(await pane.find({ type: 'Button', key: 'pin:a', text: /📌/ })).toBeTruthy()
  expect(await pane.find({ type: 'Button', key: 'pin:b' })).toBeFalsy()
  expect(await onReply.find({ type: 'Button', text: /^Unpin/ })).toBeTruthy()
  await onReply.unmount()

  const sameReply = await menu('r1') // Named by its line in the log.
  await sameReply.press({ key: 'pin' })
  expect(await pane.find({ type: 'Button', key: 'pin:a' })).toBeFalsy()
  await sameReply.unmount()

  const unknown = await menu('elsewhere')
  await unknown.press({ key: 'pin' })
  expect(said).toEqual(['Pinned: question A', 'Unpinned: question A', 'Could not tell which prompt that reply answers.'])
  await unknown.unmount()

  const onTool = await menu('toolu_1', 'ToolUse')
  expect(await onTool.find({ type: 'Button' })).toBeFalsy()
  await onTool.unmount()
  await pane.unmount()
})
