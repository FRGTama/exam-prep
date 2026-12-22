import { env } from 'cloudflare:workers'
import { demoPages } from '@/lib/seed'
import { checkPages, fileExtension, maxSourceBytes, SourceError } from '@/lib/source-limits'
import type { Doc } from '@/lib/types'

const noCache = {'Cache-Control':'private, no-store'}
const missing = () => Response.json({error:'Không tìm thấy tài liệu.'}, {status:404, headers:noCache})

export class SourceStore {
  constructor(private readonly user: string) {}

  private key(id: string) {
    return 'sources/' + encodeURIComponent(this.user) + '/' + id
  }

  private async find(id: string) {
    const doc = await env.DB.prepare('SELECT id,name,pages,size,created FROM documents WHERE owner=? AND id=?')
      .bind(this.user, id).first<Doc>()
    if (!doc) throw missing()
    return doc
  }

  async read(id: string): Promise<string[]> {
    if (id.startsWith('demo-')) {
      if (!Object.hasOwn(demoPages, id)) throw missing()
      return demoPages[id]
    }
    await this.find(id)
    const obj = await env.BUCKET.get(this.key(id) + '/pages')
    if (!obj) throw missing()
    return obj.json<string[]>()
  }

  async download(id: string) {
    const demo = id.startsWith('demo-')
    const headers = new Headers(noCache)
    headers.set('X-Content-Type-Options', 'nosniff')
    headers.set('Content-Type', demo ? 'text/plain; charset=utf-8' : 'application/octet-stream')
    const name = demo ? id + '.txt' : (await this.find(id)).name
    headers.set('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(name).replace(/'/g,'%27'))
    if (demo) return new Response((await this.read(id)).join('\n\n'), {headers})
    const obj = await env.BUCKET.get(this.key(id) + '/original')
    if (!obj) throw missing()
    return new Response(obj.body, {headers})
  }

  async upload(request: Request) {
    if (Number(request.headers.get('content-length')) > maxSourceBytes + 6 * 1024 * 1024) {
      throw new SourceError('Tệp quá lớn. Hãy chia nhỏ tài liệu.')
    }
    const form = await request.formData().catch(() => null)
    const file = form?.get('file')
    const raw = form?.get('pages')
    const givenName = form?.get('name')
    if (!file || typeof file === 'string' || typeof givenName !== 'string' || typeof raw !== 'string') {
      throw new SourceError('Thiếu tệp hoặc nội dung văn bản.')
    }
    const name = givenName.replace(/[\x00-\x1f\/\\]/g,'_').trim()
    if (name.length > 255) throw new SourceError('Tên tệp quá dài.')
    fileExtension(name, file.size)
    let pages: unknown
    try { pages = JSON.parse(raw) } catch { throw new SourceError('Dữ liệu văn bản không hợp lệ.') }
    checkPages(pages)
    const doc: Doc = {id:crypto.randomUUID(),name,pages:pages.length,size:file.size,created:Date.now()}
    const key = this.key(doc.id)
    try {
      await env.BUCKET.put(key + '/original', file)
      await env.BUCKET.put(key + '/pages', JSON.stringify(pages))
      await env.DB.prepare('INSERT INTO documents (owner,id,name,pages,size,created) VALUES (?,?,?,?,?,?)')
        .bind(this.user, doc.id, doc.name, doc.pages, doc.size, doc.created).run()
    } catch (error) {
      await env.BUCKET.delete([key + '/original', key + '/pages']).catch(() => {})
      throw error
    }
    return doc
  }

  async remove(id: string) {
    if (id.startsWith('demo-')) throw new SourceError('Tài liệu mẫu được giữ lại để tra cứu.')
    await this.find(id)
    const result = await env.DB.prepare(`DELETE FROM documents WHERE owner=? AND id=?
      AND NOT EXISTS (SELECT 1 FROM courses c, json_each(c.data, '$.sources') s
      WHERE c.owner=? AND s.value=?)`).bind(this.user, id, this.user, id).run()
    if (!result.meta.changes) {
      throw Response.json({error:'Tài liệu đang được dùng trong bài giảng. Hãy gỡ liên kết trước khi xóa.'}, {status:409})
    }
    const key = this.key(id)
    await env.BUCKET.delete([key + '/original',key + '/pages'])
  }
}

export function sourcePages(user: string, id: string): Promise<string[]> {
  return new SourceStore(user).read(id)
}
