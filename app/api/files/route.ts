import { owner } from '@/server/auth'
import { SourceStore } from '@/server/files'
import { SourceError } from '@/lib/source-limits'

export const dynamic = 'force-dynamic'

async function handle(request: Request) {
  const json = (body: object, status=200) => Response.json(body, {
    status, headers:{'Cache-Control':'private, no-store'}
  })
  try {
    const store = new SourceStore(await owner(request))
    const url = new URL(request.url)
    const id = url.searchParams.get('id')
    if (request.method === 'POST') return json(await store.upload(request), 201)
    if (!id || id.length > 128) throw new SourceError('Thiếu mã tài liệu.')
    if (request.method === 'DELETE') {
      await store.remove(id)
      return json({ok:true})
    }
    if (!url.searchParams.has('page')) return await store.download(id)
    const page = Number(url.searchParams.get('page'))
    const pages = await store.read(id)
    if (!Number.isInteger(page) || page < 1 || page > pages.length) throw new SourceError('Trang không tồn tại.')
    return json({text:pages[page-1]})
  } catch (err) {
    if (err instanceof Response) return err
    if (err instanceof SourceError) return json({error:err.message},400)
    return json({error:'Không thể truy cập kho tài liệu. Hãy thử lại sau.'},500)
  }
}

export const GET = handle
export const POST = handle
export const DELETE = handle
