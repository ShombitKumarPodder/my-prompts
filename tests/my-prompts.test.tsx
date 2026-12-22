import { expect, mock, test } from 'claude-code/testing'

const line = (o: object) => JSON.stringify({ type: 'user', ...o }) + '\n'
const ask = (uuid: string, minute: string, content: string, more = {}) =>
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

const PANE = {
  plugin: 'my-prompts',
  component: 'Pane',
  requestId: 'my-prompts',
  surface: 'desktop',
  props: { title: 'My prompts', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const

function engine(on: any, log: { text: string }, pins = {}) {
  mock.store(on, pins)
  const bytes = () => new TextEncoder().encode(log.text)
  on('command.register', () => ({ value: { command: 'prompts' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.info', () => ({ value: { transcriptPath: '/log.jsonl' } }))
  on('fs.stat', () => {
    if (!log.text) throw new Error('ENOENT')
    return { value: { kind: 'file', size: bytes().length, mtimeMs: 1, isLink: false } }
  })
  on('fs.read', (_: any, e: any) => ({
    value: new TextDecoder().decode(bytes().slice(e.offset ?? 0, (e.offset ?? 0) + (e.length ?? 1e9))),
  }))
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
    on('env.get', () => ({ value: 'wayland' }) as any)
    on('process.hookEnv', () => ({ value: { CLAUDE_PLUGIN_DATA: '/data' } }) as any)
    on('process.run', (_: any, e: any) => {
      ran.push([...e.argv, e.init?.env?.CLAUDE_PLUGIN_DATA ?? e.env?.CLAUDE_PLUGIN_DATA])
      return { value: { exitCode, stdout: '', stderr: '' } } as any
    })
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
