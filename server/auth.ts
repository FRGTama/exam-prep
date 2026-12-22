import { getChatGPTUser } from '@/app/chatgpt-auth'
export async function identity() {
  const user = await getChatGPTUser()
  if (user) return user
  if (process.env.NODE_ENV === 'development')
    return {
      userId: 'preview-local',
      displayName: 'Học viên',
      email: 'preview@localhost',
    }
  throw Response.json({ error: 'Đăng nhập để tiếp tục.' }, { status: 401 })
}
export async function owner(req: Request) {
  const origin = req.headers.get('origin')
  if (
    req.method !== 'GET' &&
    origin &&
    new URL(req.url).origin !== origin &&
    process.env.NODE_ENV !== 'development'
  )
    throw Response.json(
      { error: 'Nguồn truy cập không hợp lệ.' },
      { status: 403 },
    )
  return (await identity()).userId
}
