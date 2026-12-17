import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On, PromptOrigin } from 'claude-code'

const COMPOSER: PromptOrigin = { kind: 'composer' }

/** The engine beneath the mod: what Haiku says and what the person answers. */
function world(on: On, options: { replies?: string[]; answer?: string | null }) {
  const seen = {
    steps: [] as { model: string; effort?: unknown }[],
    asked: 0,
    filled: [] as string[],
    context: undefined as readonly string[] | undefined,
    classified: 0,
    session: { model: 'claude-opus-5-5', hasReply: false },
  }
  const replies = [...(options.replies ?? [])]

  mock.store(on)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'auto-model' } }))
  on('session.model', () => ({ value: seen.session.model }))
  on('session.messages', () => ({
    value: seen.session.hasReply
      ? [{ role: 'assistant' as const, text: 'ok', toolUses: [] }]
      : [],
  }))
  on('model.complete', () => {
    seen.classified += 1
    const text = replies.shift() ?? 'nonsense'

    return {
      value: {
        isAnswered: true as const,
        text,
        usage: {
          input_tokens: 1,
          output_tokens: 1,
          cache_read_input_tokens: 0,
          cache_creation_input_tokens: 0,
        },
      },
    }
  })
  on('ui.toast', () => ({ value: undefined }))
  // `$.ui.ask` is a call of the AskUserQuestion tool.
  on('tool.call', { tool: 'AskUserQuestion' }, (_, e) => {
    seen.asked += 1
    const { answer } = options
    if (answer === null || answer === undefined) return { deny: 'dismissed' }

    const { questions } = e
    const question = questions[0]?.question ?? ''

    return { result: { questions, answers: { [question]: answer } } }
  })
  on('prompt.fill', (_, e) => {
    seen.filled.push(e.text)

    return { isFilled: true }
  })
  on('prompt.submit', (_, e) => {
    seen.context = e.context

    return { text: e.text }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.step', async function* (_, e) {
    seen.steps.push({ model: e.model, effort: e.effort })

    return {
      turnId: e.turnId,
      index: e.index,
      answer: '',
      toolUses: [],
      stopReason: 'end_turn' as const,
      usage: null,
    }
  })

  return seen
}

const start = ($: Engine) =>
  $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

const turn = ($: Engine, text: string) =>
  $.turn.start({ text, turnId: 't1' })

async function step($: Engine, extra: { agentId?: string; model?: string } = {}) {
  const stream = $.turn.step({
    turnId: 't1',
    index: 0,
    model: 'claude-opus-5-5',
    messageCount: 1,
    ...extra,
  })
  for await (const _ of stream) {
    // drain
  }
}

const submit = ($: Engine, text: string) =>
  $.prompt.submit({ text, wait: false, origin: COMPOSER })

test('a new thread is pinned to the classified model', async ($, on) => {
  const seen = world(on, { replies: ['{"tier":"quick"}'] })
  await start($)
  await turn($, 'what is a monad?')
  await step($)
  await step($)

  expect(seen.steps).toEqual([
    { model: 'haiku', effort: 'low' },
    { model: 'haiku', effort: 'low' },
  ])
})

test('subagents and fallback models are left alone', async ($, on) => {
  const seen = world(on, { replies: ['{"tier":"quick"}'] })
  await start($)
  await turn($, 'hi')
  await step($)
  await step($, { agentId: 'a1' })
  await step($, { model: 'claude-sonnet-5-5' })

  expect(seen.steps.map(s => s.model)).toEqual([
    'haiku',
    'claude-opus-5-5',
    'claude-sonnet-5-5',
  ])
})

test('a failed classification never pins later', async ($, on) => {
  const seen = world(on, { replies: ['nonsense', '{"tier":"quick"}'] })
  await start($)
  await turn($, 'first')
  seen.session.hasReply = true
  await turn($, 'second')
  await step($)

  expect(seen.classified).toBe(1)
  expect(seen.steps[0]?.model).toBe('claude-opus-5-5')
})

test('a resumed thread is not classified', async ($, on) => {
  const seen = world(on, { replies: ['{"tier":"quick"}'] })
  seen.session.hasReply = true
  await start($)
  await turn($, 'carry on')

  expect(seen.classified).toBe(0)
})

test('/model releases the pin', async ($, on) => {
  const seen = world(on, { replies: ['{"tier":"quick"}'] })
  await start($)
  await turn($, 'hi')
  seen.session.model = 'claude-sonnet-5-5'
  await step($, { model: 'claude-sonnet-5-5' })

  expect(seen.steps[0]?.model).toBe('claude-sonnet-5-5')
})

async function thread($: Engine, seen: ReturnType<typeof world>) {
  await start($)
  await turn($, 'rename this variable')
  seen.session.hasReply = true
}

test('a self-contained harder task is delegated without asking', async ($, on) => {
  const seen = world(on, {
    replies: ['{"tier":"quick"}', '{"tier":"deep","approach":"subagent"}'],
  })
  await thread($, seen)
  await submit($, 'find why the build is flaky')

  expect(seen.asked).toBe(0)
  expect(seen.context?.[0]).toContain('model "opus", effort "high"')
})

test('a small step down stays inline', async ($, on) => {
  const seen = world(on, {
    replies: ['{"tier":"complex"}', '{"tier":"standard","approach":"subagent"}'],
  })
  await thread($, seen)
  await submit($, 'add a test')

  expect(seen.asked).toBe(0)
  expect(seen.context).toBeUndefined()
})

const HARDER = [
  '{"tier":"quick"}',
  '{"tier":"deep","approach":"new-chat"}',
  '{"tier":"deep","approach":"new-chat"}',
]

test('Continue sends the prompt, and asks again next time', async ($, on) => {
  const seen = world(on, { replies: HARDER, answer: 'Continue' })
  await thread($, seen)
  await submit($, 'redesign the storage layer')
  await submit($, 'redesign it again')

  expect(seen.asked).toBe(2)
})

test("Don't ask again is remembered for the thread", async ($, on) => {
  const seen = world(on, { replies: HARDER, answer: "Don't ask again" })
  await thread($, seen)
  await submit($, 'redesign the storage layer')
  await submit($, 'redesign it again')

  expect(seen.asked).toBe(1)
})

for (const answer of ['Stop', null]) {
  test(`${answer ?? 'dismissing'} drops the prompt and puts it back`, async ($, on) => {
    const seen = world(on, { replies: HARDER, answer })
    await thread($, seen)
    const result = await submit($, 'redesign the storage layer')

    expect(result.drop).toContain('/clear')
    expect(seen.filled).toEqual(['redesign the storage layer'])
  })
}

test('off stops new threads from being routed', async ($, on) => {
  const seen = world(on, { replies: ['{"tier":"quick"}'] })
  await start($)
  await $.command.run({
    command: 'auto-model',
    args: 'off',
    origin: COMPOSER,
    presentation: { isFullscreen: false, columns: 80 },
  })
  await turn($, 'hi')
  await step($)

  expect(seen.classified).toBe(0)
  expect(seen.steps[0]?.model).toBe('claude-opus-5-5')
})
