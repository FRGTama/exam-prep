import { env } from 'cloudflare:workers'
import { DocumentParts, sqlitePrefix } from './document-parts'
import { demoPages } from '@/lib/seed'
import { checkPages, fileExtension, maxSourceBytes, SourceError } from '@/lib/source-limits'
import type { Doc } from '@/lib/types'

const noCache = {'Cache-Control':'private, no-store'}
const missing = () => Response.json({error:'Không tìm thấy tài liệu.'}, {status:404, headers:noCache})

// Never log document text, object keys, filenames, headers or raw provider messages.
export function storageFault(error: unknown) {
  const message = error instanceof Error ? error.message : ''
  if (/undefined|null/i.test(message)) return 'binding-or-value'
  if (/length|stream|buffer/i.test(message)) return 'body'
  if (/quota|limit|too large/i.test(message)) return 'limit'
  if (/denied|unauthorized|forbidden/i.test(message)) return 'access'
  if (/constraint|no such table/i.test(message)) return 'schema'
  if (/timeout|network/i.test(message)) return 'network'
  return error instanceof TypeError ? 'type' : 'unknown'
}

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
    if (id.startsWith(sqlitePrefix)) {
      const bytes = await new DocumentParts(this.user, id).load('pages')
      return JSON.parse(bytes.toString('utf8'))
    }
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
    if (id.startsWith(sqlitePrefix)) {
      const bytes = await new DocumentParts(this.user, id).load('original')
      return new Response(new Uint8Array(bytes), {headers})
    }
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
    const record = () => env.DB.prepare(
      'INSERT INTO documents (owner,id,name,pages,size,created) VALUES (?,?,?,?,?,?)'
    ).bind(this.user, doc.id, doc.name, doc.pages, doc.size, doc.created)
    // Use bytes with an explicit length, independent of multipart File stream support.
    const original = await file.arrayBuffer()
    const text = JSON.stringify(pages)
    let stage = 'original'
    let fallback = false
    try {
      await env.BUCKET.put(key + '/original', original)
      stage = 'pages'
      await env.BUCKET.put(key + '/pages', text)
    } catch (error) {
      console.warn('files.r2.write', stage, storageFault(error))
      await this.cleanup(key)
      doc.id = sqlitePrefix + doc.id
      fallback = true
    }
    try {
      if (fallback) await new DocumentParts(this.user, doc.id).save(record(), original, text)
      else await record().run()
    } catch (error) {
      if (error instanceof Response) throw error
      console.error('files.db.write', fallback ? 'parts' : 'record', storageFault(error))
      if (!fallback) await this.cleanup(key)
      throw Response.json({error:'Chưa lưu được tài liệu vào cơ sở dữ liệu. Vui lòng thử lại. (DOC-DB)'}, {status:503})
    }
    return doc
  }

  private async cleanup(key: string) {
    try {
      await env.BUCKET.delete([key + '/original', key + '/pages'])
    } catch (error) {
      console.warn('files.r2.cleanup', storageFault(error))
    }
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
    // SQLite parts are deleted by the foreign key cascade.
    if (!id.startsWith(sqlitePrefix)) await this.cleanup(this.key(id))
  }
}

export function sourcePages(user: string, id: string): Promise<string[]> {
  return new SourceStore(user).read(id)
}
