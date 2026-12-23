import {
  createOpenAIOAuthTransport,
  type OpenAIOAuth,
} from '@openai-oauth/core'
import { createParser } from 'eventsource-parser'
import { z } from 'zod'

const failures = {
  AUTH: [
    401,
    'Phiên AI đã hết hạn hoặc bị từ chối. Hãy kết nối lại trong Cài đặt.',
  ],
  ACCESS: [
    403,
    'ChatGPT từ chối quyền truy cập. Kiểm tra quyền dùng AI của tài khoản.',
  ],
  LIMIT: [429, 'Đã chạm giới hạn sử dụng AI. Vui lòng thử lại sau.'],
  MODEL: [503, 'Chưa tìm được model tương thích với tài khoản này.'],
  CONTEXT: [
    413,
    'Ngữ cảnh quá dài. Hãy chọn ít tài liệu hơn hoặc rút ngắn yêu cầu.',
  ],
  REQUEST: [502, 'ChatGPT không chấp nhận yêu cầu tạo bài.'],
  TIMEOUT: [504, 'ChatGPT phản hồi quá chậm. Vui lòng thử lại.'],
  NETWORK: [
    503,
    'Máy chủ Luma chưa kết nối được với ChatGPT. Hãy thử lại sau.',
  ],
  SERVICE: [503, 'Dịch vụ AI tạm gián đoạn. Hãy thử lại sau.'],
  STREAM: [502, 'Chưa nhận đủ nội dung từ ChatGPT. Hãy thử lại.'],
} as const

class Failure extends Error {
  constructor(
    readonly code: keyof typeof failures,
    readonly upstream = 0,
  ) {
    super(code)
  }
}

const detail = z.object({
  message: z.string().optional(),
  code: z.string().optional(),
  type: z.string().optional(),
})
const problem = detail.extend({
  detail: z.string().optional(),
  error: detail.optional(),
})
function rejected(status: number, body: unknown): Failure {
  // Inspect provider messages only for classification. Never return or log them.
  const info = problem.safeParse(body).data
  const text = [
    info?.code,
    info?.type,
    info?.message,
    info?.detail,
    info?.error?.code,
    info?.error?.message,
    info?.error?.type,
  ].join(' ')
  if (
    (status >= 300 && status < 400) ||
    status === 401 ||
    /invalid_token|token_expired/i.test(text)
  )
    return new Failure('AUTH', status)
  if (status === 403) return new Failure('ACCESS', status)
  if (status === 429 || /usage_limit|rate_limit|quota_exceeded/i.test(text))
    return new Failure('LIMIT', status)
  if (
    status === 413 ||
    /context_length|context window|too many tokens/i.test(text)
  )
    return new Failure('CONTEXT', status)
  if (
    /model_not_found|unsupported_model|model.{0,90}(not supported|unsupported|not available|unavailable|does not exist)/i.test(
      text,
    )
  )
    return new Failure('MODEL', status)
  if (status >= 500) return new Failure('SERVICE', status)
  return new Failure('REQUEST', status)
}

const outputItem = z.object({
  type: z.string(),
  role: z.string().optional(),
  content: z
    .array(z.object({ type: z.string(), text: z.string().optional() }))
    .optional(),
})
function itemText(item: unknown) {
  const value = outputItem.safeParse(item).data
  if (value?.type !== 'message' || value.role !== 'assistant') return ''
  return (
    value.content
      ?.filter((p) => p.type === 'output_text')
      .map((p) => p.text)
      .join('') ?? ''
  )
}
function completed(payload: unknown, fallback = '') {
  const data = z
    .object({
      status: z.string().optional(),
      error: z.unknown(),
      output: z.array(z.unknown()).optional(),
      output_text: z.string().optional(),
    })
    .safeParse(payload).data
  if (data?.error) throw rejected(200, data.error)
  if (!data || (data.status && data.status !== 'completed'))
    throw new Failure('STREAM', 200)
  const text =
    data.output?.map(itemText).join('') || data.output_text || fallback
  if (!text.trim()) throw new Failure('STREAM', 200)
  return text
}

async function readReply(res: Response) {
  if (!res.ok) throw rejected(res.status, await res.json().catch(() => null))
  if (res.headers.get('content-type')?.includes('application/json'))
    return completed(await res.json().catch(() => null))
  if (!res.body) throw new Failure('STREAM', res.status)
  // Some responses contain only the final assistant message. Others send
  // deltas and an empty completion envelope. Never append both copies.
  let final: string | undefined
  let deltas = '',
    items = ''
  const parser = createParser({
    maxBufferSize: 2_000_000,
    onError(err) {
      if (err.type === 'max-buffer-size-exceeded')
        throw new Failure('STREAM', 200)
    },
    onEvent({ event, data }) {
      if (final || data === '[DONE]') return
      let packet
      try {
        packet = JSON.parse(data)
      } catch {
        throw new Failure('STREAM', 200)
      }
      const type = packet?.type ?? event
      if (type === 'error' || type === 'response.failed')
        throw rejected(200, packet.response ?? packet)
      if (type === 'response.incomplete' || type === 'response.cancelled')
        throw new Failure('STREAM', 200)
      if (
        type === 'response.output_text.delta' &&
        typeof packet.delta === 'string'
      )
        deltas += packet.delta
      if (type === 'response.output_item.done') items += itemText(packet.item)
      if (deltas.length + items.length > 500000)
        throw new Failure('STREAM', 200)
      if (type === 'response.completed')
        final = completed(packet.response, items || deltas)
    },
  })
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  try {
    while (!final) {
      const next = await reader.read()
      if (next.done) {
        parser.feed(decoder.decode() + '\n\n')
        break
      }
      parser.feed(decoder.decode(next.value, { stream: true }))
    }
  } finally {
    void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
  if (!final) throw new Failure('STREAM', 200)
  return final
}

const catalog = z.object({ data: z.array(z.object({ id: z.string() })) })
const preferred = 'gpt-5.4-mini'
export async function requestTutor(
  credentials: OpenAIOAuth,
  instructions: string,
  input: string,
) {
  const timeout = AbortSignal.timeout(100000)
  try {
    const transport = createOpenAIOAuthTransport({
      auth: () => credentials.getSession(),
      responsesState: false,
      // Workers support manual redirects. Never forward OAuth headers to another origin.
      fetch: (url, init) =>
        fetch(url, { ...init, signal: timeout, redirect: 'manual' }),
    })
    // This catalog is scoped to the signed-in account and reused by the SDK
    // for model-specific defaults. Don't hardcode a reasoning level.
    const list = await transport.request('/models').catch(() => null)
    const data = list?.ok
      ? catalog.safeParse(await list.json().catch(() => null)).data
      : undefined
    if (list && !list.ok) await list.body?.cancel().catch(() => {})
    const models = data?.data
      .map((m) => m.id)
      .filter(
        (id) =>
          /^gpt-\d[\w.-]*$/.test(id) &&
          !/image|audio|realtime|pro($|-)/.test(id),
      )
    if (models && !models.length) throw new Failure('MODEL')
    const candidates = [
      ...new Set(
        models?.includes(preferred)
          ? [preferred, ...models]
          : (models ?? [preferred]),
      ),
    ]
    for (const model of candidates.slice(0, 2)) {
      const res = await transport.request('/responses', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'text/event-stream',
        },
        body: JSON.stringify({
          model,
          instructions,
          input,
          stream: true,
          store: false,
        }),
      })
      try {
        return await readReply(res)
      } catch (e) {
        // Only retry an explicit model rejection, never a partially generated lesson.
        if (
          !(
            e instanceof Failure &&
            e.code === 'MODEL' &&
            [400, 404, 422].includes(e.upstream) &&
            model === candidates[0] &&
            candidates.length > 1
          )
        )
          throw e
      }
    }
    throw new Failure('MODEL')
  } catch (e) {
    const fault = timeout.aborted
      ? new Failure('TIMEOUT')
      : e instanceof Failure
        ? e
        : new Failure('NETWORK')
    const [status, message] = failures[fault.code]
    console.error('tutor.request', fault.code, fault.upstream)
    throw Response.json(
      { error: message + ' (AI-' + fault.code + ')' },
      { status, headers: { 'cache-control': 'no-store' } },
    )
  }
}
