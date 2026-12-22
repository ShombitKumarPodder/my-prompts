import { expect, test } from 'claude-code/testing'

test('a typed prompt asks for its chapter; a plugin or helper prompt does not', async ($, on) => {
  on('prompt.submit', (_, e) => ({ text: e.text, context: e.context }))
  const send = (text: string, kind: string) => $.prompt.submit({ text, origin: { kind } } as any) as Promise<any>

  const mine = await send('tell me about\n"India" and AI democratization please', 'composer')
  expect(mine.context[0]).toMatch(/"title":"\d\d:\d\d tell me about \\"India\\" and AI/)
  expect(mine.text).toBe('tell me about\n"India" and AI democratization please')
  expect((await send('done', 'task-notification')).context).toBeFalsy()
})
