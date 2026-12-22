'use client'
import {
  createSessionStore,
  openaiAuthHeaders,
  useSignInWithChatGPT,
} from '@openai-oauth/react'
import { useState } from 'react'
import type { Course } from './types'

export async function disconnectAI(): Promise<void> {
  await createSessionStore().clear()
}

export function AIConnect() {
  const session = useSignInWithChatGPT({
    callbackPath: '/ai-return',
    openMode: 'popup',
  })
  const [failure, setFailure] = useState(false)
  const busy = ['checking', 'starting', 'redirecting'].includes(session.status)
  return (
    <div
      style={{
        display: 'grid',
        gap: 10,
        lineHeight: 1.65,
        justifyItems: 'start',
        fontSize: 14,
      }}
    >
      {session.isSignedIn ? (
        <>
          <span>Đã kết nối ChatGPT trên trình duyệt này.</span>
          <button
            type="button"
            className="secondary"
            onClick={() => session.logout().catch(() => setFailure(true))}
          >
            Ngắt kết nối AI
          </button>
        </>
      ) : (
        <>
          <span>
            Để tạo bài hoặc hỏi gia sư, hãy dùng Chrome hoặc Firefox trên máy
            tính với tiện ích Sign in with ChatGPT của dự án{' '}
            <a
              href="https://github.com/EvanZhouDev/openai-oauth"
              target="_blank"
              rel="noreferrer"
            >
              openai-oauth
            </a>
            . Đây là kết nối riêng với tài khoản AI của bạn.
          </span>
          <span>
            Khi dùng AI, trích đoạn tài liệu, hướng dẫn và tiến độ liên quan
            được gửi đến ChatGPT qua máy chủ Luma. Phiên AI được lưu trên trình
            duyệt.
          </span>
          {session.status === 'needs-extension' && (
            <a href={session.installUrl} target="_blank" rel="noreferrer">
              Cài tiện ích Sign in with ChatGPT rồi thử lại
            </a>
          )}
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => session.login()}
          >
            {busy
              ? 'Đang kết nối…'
              : session.status === 'needs-extension'
                ? 'Kiểm tra lại tiện ích'
                : 'Kết nối với ChatGPT'}
          </button>
        </>
      )}
      {(failure || session.status === 'error') && (
        <span role="alert">
          Không thể cập nhật kết nối AI. Hãy kiểm tra quyền lưu dữ liệu trình
          duyệt rồi thử lại.
        </span>
      )}
    </div>
  )
}

export async function askAI(
  kind: 'outline' | 'slide' | 'variant' | 'chat',
  course: Course,
  index: number,
  message = '',
): Promise<any> {
  const { title, sources, prompt, lessons } = course
  if (!sources.length)
    throw Error('Chọn ít nhất một tài liệu để AI có căn cứ soạn bài.')
  if (sources.length > 12) throw Error('Mỗi bài giảng dùng tối đa 12 tài liệu.')
  const headers = await openaiAuthHeaders({
    headers: { 'content-type': 'application/json' },
  }).catch(() => {
    throw Error('Hãy kết nối ChatGPT trong Cài đặt để sử dụng AI.')
  })
  const path = lessons.map((lesson, i) => {
    const { title, goal, slide, variants, chat, attempts } = lesson
    const errors = attempts
      .filter((a) => !a.ok)
      .slice(-2)
      .map((a) => {
        const quiz = a.q === 0 ? slide?.quiz : variants[a.q - 1]
        return {
          problem: quiz?.question,
          choice: quiz?.options[a.answer],
          feedback: quiz?.feedback[a.answer],
        }
      })
    return {
      title,
      goal,
      done: attempts.some((a) => a.ok),
      errors,
      ...(index === i
        ? {
            slide,
            previous: variants.slice(-4).map((v) => v.question),
            chat: chat.slice(-6),
          }
        : i === index - 1
          ? { chat: chat.slice(-2) }
          : {}),
    }
  })
  let response: Response
  try {
    response = await fetch('/api/proxy', {
      method: 'POST',
      headers,
      redirect: 'error',
      body: JSON.stringify({
        kind,
        title,
        sources,
        prompt,
        path,
        index,
        message,
      }),
    })
  } catch {
    throw Error(
      'Không thể kết nối máy chủ AI. Kiểm tra mạng và phiên đăng nhập.',
    )
  }
  const result = (await response.json().catch(() => null)) as {
    data?: unknown
    error?: string
  } | null
  if (!response.ok || result?.data === undefined)
    throw Error(result?.error || 'Không nhận được phản hồi AI. Thử lại sau.')
  return result.data
}
