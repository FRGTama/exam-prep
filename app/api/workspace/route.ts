import { identity, owner } from '@/server/auth'
import { Workspace } from '@/server/workspace'
import { ZodError } from 'zod'
export const dynamic = 'force-dynamic'
function fail(e: unknown) {
  return e instanceof Response
    ? e
    : Response.json(
        {
          error:
            e instanceof ZodError
              ? 'Kiểm tra tên, thẻ và nội dung bài giảng.'
              : 'Không thể đồng bộ dữ liệu. Thử lại sau.',
        },
        { status: e instanceof ZodError ? 400 : 500 },
      )
}
export async function GET() {
  try {
    const { userId, displayName: name, email } = await identity()
    return Response.json(
      { name, email, ...(await new Workspace(userId).init()) },
      { headers: { 'cache-control': 'private, no-store' } },
    )
  } catch (e) {
    return fail(e)
  }
}
export async function POST(r: Request) {
  try {
    return await new Workspace(await owner(r)).change(await r.json())
  } catch (e) {
    return fail(e)
  }
}
