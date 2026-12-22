'use client'
import { useSignInWithChatGPT } from '@openai-oauth/react'
import { useEffect } from 'react'

// The SDK validates the callback state, exchanges the code and clears the URL.
export default function AIResult() {
  const { status } = useSignInWithChatGPT({ callbackPath: '/ai-return' })
  useEffect(() => {
    if (status === 'signed-in' && window.opener) return
    if (status === 'signed-in' || status === 'signed-out')
      window.location.replace('/')
    if (status === 'error') window.history.replaceState(null, '', '/ai-return')
  }, [status])
  return (
    <main style={{ padding: '10vh 8vw' }}>
      <h1>Kết nối ChatGPT</h1>
      {status === 'error' ? (
        <p>
          Không hoàn tất được kết nối. Kiểm tra tiện ích và quyền lưu dữ liệu
          rồi <a href="/">quay lại Luma</a> để thử lại.
        </p>
      ) : (
        <p>Đang kiểm tra kết nối…</p>
      )}
    </main>
  )
}
