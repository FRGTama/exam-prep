import test from 'node:test'
import assert from 'node:assert/strict'
import { loader } from './runtime.js'

const stubs = {
  '@/server/files': {
    sourcePages: async (user, id) => [
      'Giới thiệu',
      'Kiến thức về hàm kích hoạt ReLU',
    ],
  },
  '@/server/workspace': {
    loadPrefs: async () => ({ prompt: 'giảng từng bước' }),
  },
}
const quiz = {
  question: 'Giá trị ReLU(−2) là bao nhiêu?',
  options: ['0', '1', '2', '−2'],
  correct: 0,
  hint: 'Xét dấu',
  feedback: ['max(0,−2)=0', 'Sai giá trị', 'Sai dấu', 'Không âm'],
}
const slide = {
  example: 'e',
  concept: 'c',
  worked: 'w',
  tip: 't',
  quiz,
  refs: [2],
}
test('Tutor binds citation indices, rejects fabricated sources and duplicate quiz options', () => {
  const { parseTutorOutput } = loader(stubs)('@/server/proxy')
  const refs = [
    { id: 'doc', page: 3 },
    { id: 'doc', page: 6 },
  ]
  assert.deepEqual(
    parseTutorOutput('slide', JSON.stringify(slide), refs).refs,
    [refs[1]],
  )
  assert.throws(() => parseTutorOutput('slide', JSON.stringify(slide), []))
  assert.throws(() =>
    parseTutorOutput(
      'variant',
      JSON.stringify({ ...quiz, options: ['a', 'a', 'c', 'd'] }),
      refs,
    ),
  )
})
test('Tutor requires an AI connection and includes errors and relevant pages in the next lesson', async () => {
  let input
  const { TutorProxy } = loader({
    ...stubs,
    './tutor-transport': {
      requestTutor: async (_, instructions, prompt) => {
        assert.match(instructions, /Soạn đúng một bài/)
        input = JSON.parse(prompt)
        return JSON.stringify(slide)
      },
    },
  })('@/server/proxy')
  const run = async (auth) =>
    new TutorProxy(
      new Request('https://example.test/api/proxy', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(auth
            ? { authorization: 'Bearer test', 'chatgpt-account-id': 'test' }
            : {}),
        },
        body: JSON.stringify({
          title: 'ML',
          kind: 'slide',
          sources: ['book'],
          index: 1,
          path: [
            {
              title: 'a',
              goal: 'learn',
              done: false,
              errors: [{ choice: '−2' }],
            },
            { title: 'ReLU', goal: 'ReLU', done: false, errors: [] },
          ],
        }),
      }),
      'a',
    ).run()
  assert.equal((await run(false)).status, 401)
  const r = await run(true)
  assert.equal(r.status, 200)
  assert.equal(input.path[0].errors[0].choice, '−2')
  assert.equal(input.globalPrompt, 'giảng từng bước')
  assert.equal(input.sources[1].page, 2)
  assert.deepEqual((await r.json()).data.refs, [{ id: 'book', page: 2 }])
})

// Exercise the actual OAuth client and stream reader, mocking only outbound HTTP.
function setup(t, reply, catalog = ['gpt-5.4-mini', 'gpt-5.4']) {
  const original = globalThis.fetch
  const calls = []
  t.after(() => {
    globalThis.fetch = original
  })
  globalThis.fetch = async (url, init) => {
    assert.equal(init.redirect, 'manual')
    const target = new URL(url)
    if (target.hostname === 'registry.npmjs.org') {
      assert.equal(new Headers(init.headers).has('authorization'), false)
      return Response.json({ version: '0.144.1' })
    }
    assert.equal(target.hostname, 'chatgpt.com')
    assert.equal(init.headers.get('authorization'), 'Bearer mock')
    assert.equal(init.headers.get('chatgpt-account-id'), 'student')
    if (target.pathname.endsWith('/models'))
      return Response.json({ models: catalog.map((slug) => ({ slug })) })
    assert.match(target.pathname, /\/responses$/)
    const body = JSON.parse(init.body)
    calls.push(body)
    return reply(body, calls.length)
  }
  const { TutorProxy } = loader(stubs)('@/server/proxy')
  const run = () =>
    new TutorProxy(
      new Request('https://example.test/api/proxy', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer mock',
          'chatgpt-account-id': 'student',
        },
        body: JSON.stringify({
          title: 'ML',
          kind: 'outline',
          sources: ['book'],
          index: 0,
          path: [],
        }),
      }),
      'student',
    ).run()
  return { calls, run }
}

const lesson = { title: 'Kích hoạt', goal: 'Nhận biết ReLU' }
const output = JSON.stringify({ lessons: [lesson] })
const item = {
  type: 'message',
  role: 'assistant',
  content: [{ type: 'output_text', text: output }],
}
const completed = {
  type: 'response.completed',
  response: { status: 'completed', output: [item] },
}
function events(...packets) {
  const bytes = new TextEncoder().encode(
    packets
      .map(
        (p) =>
          'event: ' + p.type + '\r\ndata: ' + JSON.stringify(p) + '\r\n\r\n',
      )
      .join(''),
  )
  return new Response(
    new ReadableStream({
      start(controller) {
        for (let i = 0; i < bytes.length; i += 7)
          controller.enqueue(bytes.slice(i, i + 7))
        controller.close()
      },
    }),
    { headers: { 'content-type': 'text/event-stream' } },
  )
}
test('An account without the default model receives a complete Vietnamese lesson from the final SSE event', async (t) => {
  const { calls, run } = setup(t, () => events(completed), [
    'gpt-image-2',
    'gpt-5.4',
  ])
  const res = await run()
  assert.equal(res.status, 200)
  assert.equal((await res.json()).data[0].title, lesson.title)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].model, 'gpt-5.4')
  assert.equal(calls[0].store, false)
  assert.equal(calls[0].input.length, 1)
  assert.match(calls[0].instructions, /Tạo mục lục/)
})
test('Retry once on explicit model rejection, accept split deltas without duplicating the final answer', async (t) => {
  const { calls, run } = setup(t, (_, n) =>
    n === 1
      ? Response.json({ error: { code: 'model_not_found' } }, { status: 400 })
      : events(
          { type: 'response.output_text.delta', delta: output },
          completed,
        ),
  )
  assert.equal((await run()).status, 200)
  assert.deepEqual(
    calls.map((b) => b.model),
    ['gpt-5.4-mini', 'gpt-5.4'],
  )
})
test('An empty completion envelope uses deltas. Interrupted streams fail closed', async (t) => {
  const delta = { type: 'response.output_text.delta', delta: output }
  const { run } = setup(t, (_, n) =>
    n === 1
      ? events(delta, {
          type: 'response.completed',
          response: { status: 'completed' },
        })
      : events(delta),
  )
  assert.equal((await run()).status, 200)
  assert.match((await (await run()).json()).error, /AI-STREAM/)
})
test('Accept JSON results and classify failures without leaking secrets or retrying after generation', async (t) => {
  const cases = [
    [302, 'AUTH'],
    [401, 'AUTH'],
    [403, 'ACCESS'],
    [429, 'LIMIT'],
    [413, 'CONTEXT'],
    [503, 'SERVICE'],
    [400, 'REQUEST'],
  ]
  const { calls, run } = setup(t, (_, n) => {
    if (n === 1) return Response.json(completed.response)
    if (n === 2)
      return events({
        type: 'response.failed',
        response: { error: { code: 'rate_limit_exceeded' } },
      })
    return Response.json(
      { error: { message: 'private-material' } },
      { status: cases[n - 3][0] },
    )
  })
  assert.equal((await run()).status, 200)
  assert.equal((await run()).status, 429)
  for (const [, code] of cases) {
    const res = await run()
    const { error } = await res.json()
    assert.match(error, new RegExp('AI-' + code))
    assert.doesNotMatch(error, /private-material|mock/)
  }
  assert.equal(calls.length, cases.length + 2)
})
