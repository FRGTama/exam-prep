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
  '@openai-oauth/ai-sdk': { createOpenAIOAuth: () => () => ({}) },
  '@openai-oauth/react/server': {
    openaiCredentials: (r) => {
      if (!r.headers.has('authorization')) throw Error('Not connected')
      return {}
    },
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
  const { parseTutorOutput } = loader({ ...stubs, ai: {} })('@/server/proxy')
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
    ai: {
      generateText: async ({ prompt }) => {
        input = JSON.parse(prompt)
        return { text: JSON.stringify(slide) }
      },
    },
  })('@/server/proxy')
  const run = async (auth) =>
    new TutorProxy(
      new Request('https://example.test/api/proxy', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(auth ? { authorization: 'test' } : {}),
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
