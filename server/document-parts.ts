import { env } from 'cloudflare:workers'
import { Buffer } from 'node:buffer'

// Bound the size of the atomic D1 batch and each individual SQLite row.
// The prefix selects the storage backend without changing existing documents.
const partBytes = 384 * 1024
const maxBytes = 4 * 1024 * 1024
export const sqlitePrefix = 'sql-'

export class DocumentParts {
  constructor(private owner: string, private id: string) {}

  async save(record: D1PreparedStatement, original: ArrayBuffer, pages: string) {
    if (original.byteLength + Buffer.byteLength(pages) > maxBytes) {
      throw Response.json({error:'Kho tệp tạm gián đoạn. Bản dự phòng chỉ nhận tối đa 4 MB gồm tệp và văn bản. Hãy chia nhỏ hoặc thử lại sau.'}, {status:503})
    }
    const writes = [record]
    const insert = env.DB.prepare(
      'INSERT INTO document_parts (owner,document_id,kind,part,payload) VALUES (?,?,?,?,?)'
    )
    const add = (kind: string, data: Buffer) => {
      for (let start = 0; start < data.length; start += partBytes) {
        const payload = data.subarray(start, start + partBytes).toString('base64')
        writes.push(insert.bind(this.owner, this.id, kind, start / partBytes, payload))
      }
    }
    add('original', Buffer.from(original))
    add('pages', Buffer.from(pages))
    await env.DB.batch(writes)
  }

  async load(kind: 'original' | 'pages') {
    const { results } = await env.DB.prepare(
      'SELECT part,payload FROM document_parts WHERE owner=? AND document_id=? AND kind=? ORDER BY part'
    ).bind(this.owner, this.id, kind).all<{part:number, payload:string}>()
    if (!results.length || results.some((row,i) => row.part !== i)) throw new Error('Missing document part')
    return Buffer.concat(results.map(row => Buffer.from(row.payload, 'base64')))
  }
}
