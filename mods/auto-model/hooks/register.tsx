// auto-model: Haiku picks the model and effort a new thread runs on. The pick
// holds for the whole thread, since switching mid-thread drops the prompt
// cache. A later prompt that needs a different model goes to a subagent, or the
// person is asked whether to start a new chat.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Pin } from '../types'
import {
  ROUTES,
  classifyRequest,
  delegation,
  describe,
  isWorthMoving,
  parseVerdict,
} from './routing'

type Settings = { isOn: boolean; isAsking: boolean; isDelegating: boolean }

const DEFAULTS: Settings = { isOn: true, isAsking: true, isDelegating: true }
const pinned = atom({ plugin: 'metaskills', key: 'pin' } as const, null)

const CONTINUE = 'Continue'
const STOP = 'Stop'
const QUIET = "Don't ask again"

async function settings($: EngineInterface): Promise<Settings> {
  const stored = (await $.store.get('settings')) as Partial<Settings> | undefined

  return { ...DEFAULTS, ...stored }
}

async function classify(
  $: EngineInterface,
  request: ReturnType<typeof classifyRequest>,
) {
  try {
    const reply = await $.model.complete(request)

    return reply.isAnswered ? parseVerdict(reply.text) : undefined
  } catch {
    return undefined
  }
}

const setPin = ($: EngineInterface, pin: Pin | null) =>
  update($, pinned, () => pin, { lasts: 'transcript' })

const hasReply = async ($: EngineInterface) =>
  (await $.session.messages()).some(message => message.role === 'assistant')

export const register: Register = on => {
  let isInteractive = false
  // The model the engine named on the pinned thread's first request. Another
  // one later is the engine's own fallback, which is left alone.
  let baseModel: string | undefined

  on('session.start', async ($, e, next) => {
    isInteractive = e.isInteractive
    baseModel = undefined
    await $.command.register({
      name: 'auto-model',
      description:
        'Model routing per thread: status, on, off, ask on|off, delegate on|off',
    })

    // A resume may land on another session model: that is not a `/model`.
    const pin = await read($, pinned)
    if (pin !== null) {
      await setPin($, { ...pin, sessionModel: await $.session.model() })
    }

    return next(e)
  })

  // A thread with no reply yet is new: nothing is cached, so pick its model.
  on('turn.start', async ($, e, next) => {
    const isSkipped =
      e.agentId !== undefined ||
      !isInteractive ||
      e.text.trim() === '' ||
      (await hasReply($))
    if (isSkipped) return next(e)

    baseModel = undefined
    if (!(await settings($)).isOn) {
      await setPin($, null)

      return next(e)
    }

    const verdict = await classify($, classifyRequest(e.text))
    if (verdict === undefined || verdict.tier === 'same') {
      await setPin($, null)
      $.ui.toast('auto-model: could not classify, keeping the session model')

      return next(e)
    }

    await setPin($, {
      tier: verdict.tier,
      sessionModel: await $.session.model(),
      firstPrompt: e.text.slice(0, 2000),
      isQuiet: false,
    })

    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    const pin = e.agentId === undefined ? await read($, pinned) : null
    if (pin === null) return yield* next(e)

    if ((await $.session.model()) !== pin.sessionModel) {
      await setPin($, null)
      $.ui.toast('auto-model: model changed by hand, routing released')

      return yield* next(e)
    }

    baseModel ??= e.model
    if (e.model !== baseModel) return yield* next(e)

    return yield* next({ ...e, ...ROUTES[pin.tier] })
  })

  on('prompt.submit', async ($, e, next) => {
    const isTyped = e.origin.kind === 'composer' || e.origin.kind === 'bridge'
    const isSkipped =
      !isInteractive ||
      !isTyped ||
      e.isMeta === true ||
      e.command !== undefined ||
      e.turnId !== undefined ||
      e.text.trim() === ''
    if (isSkipped) return next(e)

    const pin = await read($, pinned)
    if (pin === null || !(await hasReply($))) return next(e)

    const { isOn, isAsking, isDelegating } = await settings($)
    const mayAsk = isAsking && !pin.isQuiet
    if (!isOn || (!mayAsk && !isDelegating)) return next(e)

    const verdict = await classify($, classifyRequest(e.text, pin))
    if (verdict === undefined || verdict.tier === 'same') return next(e)
    if (!isWorthMoving(pin.tier, verdict.tier)) return next(e)

    if (verdict.approach === 'subagent' && isDelegating) {
      $.ui.toast(`auto-model: delegating to ${describe(verdict.tier)}`)

      return next({
        ...e,
        context: [...(e.context ?? []), delegation(verdict.tier)],
      })
    }
    if (!mayAsk) return next(e)

    let answer = STOP
    try {
      answer = await $.ui.ask(
        `This looks like ${describe(verdict.tier)} work, but the thread runs on ${describe(pin.tier)}. ` +
          'Switching mid-chat would drop the prompt cache. Continue here, or stop and start a new chat?',
        { options: [CONTINUE, STOP, QUIET], header: 'Auto model' },
      )
    } catch {
      // Dismissed: the same as Stop, so nothing is sent unwanted.
    }

    if (answer === CONTINUE) return next(e)
    if (answer === QUIET) {
      await setPin($, { ...pin, isQuiet: true })

      return next(e)
    }

    await $.prompt.fill({ text: e.text, mode: 'replace' })

    return {
      drop: `auto-model: not sent. Your prompt is back in the box: cut it, run /clear, then send it to get ${describe(verdict.tier)}.`,
    }
  })

  on('command.run', { command: 'auto-model' }, async ($, e) => {
    const [first = 'status', second] = e.args.trim().split(/\s+/).filter(Boolean)
    const current = await settings($)
    const isValue = second === 'on' || second === 'off'
    let change: Partial<Settings> | undefined

    if (first === 'on' || first === 'off') change = { isOn: first === 'on' }
    else if (first === 'ask' && isValue) change = { isAsking: second === 'on' }
    else if (first === 'delegate' && isValue) {
      change = { isDelegating: second === 'on' }
    } else if (first !== 'status') {
      return {
        text: 'Usage: /auto-model [status | on | off | ask on|off | delegate on|off]',
      }
    }

    const next = { ...current, ...change }
    if (change !== undefined) await $.store.set('settings', next)

    const pin = await read($, pinned)
    const word = (isSet: boolean) => (isSet ? 'on' : 'off')

    return {
      text:
        `auto-model ${word(next.isOn)}, ask ${word(next.isAsking)}, delegate ${word(next.isDelegating)}. ` +
        (pin === null
          ? 'This thread runs on the session model.'
          : `This thread runs on ${describe(pin.tier)}.`),
    }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const pin = await read($, pinned)
    if (pin === null || e.props.hasSurvey) return next(e)

    const { Text } = $.ui.resolve(e)

    return <Text dimColor>auto: {describe(pin.tier)}</Text>
  })
}
