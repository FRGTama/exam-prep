'use client'

import type { Doc } from './types'
import { checkLimits, checkPages, fileExtension, SourceError } from './source-limits'

/** Run extraction locally. Keep real page indexes, including blank PDF pages. */
class SourceExtractor {
  private readonly pages: string[] = []
  private length = 0

  private add(text: string) {
    const clean = text.normalize('NFC').replaceAll('\0', '').replace(/\r\n?/g, '\n').trim()
    this.length += clean.length
    checkLimits(this.pages.length + 1, this.length)
    this.pages.push(clean)
  }

  private chunks(text: string) {
    // DOCX, Markdown and TXT don't have a stable rendered page count.
    for (let start = 0; start < text.length;) {
      let end = Math.min(start + 4000, text.length)
      if (end < text.length) {
        const previousBreak = Math.max(text.lastIndexOf(' ', end), text.lastIndexOf('\n', end))
        if (previousBreak > start + 2000) end = previousBreak
        if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--
      }
      this.add(text.slice(start, end))
      start = end
    }
  }

  private async pdf(data: Uint8Array) {
    const [pdfjs, worker] = await Promise.all([
      import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    ])
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    const job = pdfjs.getDocument({ data, isEvalSupported: false, useSystemFonts: true })
    try {
      const pdf = await job.promise
      checkLimits(pdf.numPages, 0)
      for (let index = 1; index <= pdf.numPages; index++) {
        const page = await pdf.getPage(index)
        const { items } = await page.getTextContent()
        this.add(items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join(''))
        page.cleanup()
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'PasswordException') {
        throw new SourceError('PDF có mật khẩu. Hãy tải bản không khóa.')
      }
      throw error
    } finally {
      await job.destroy()
    }
  }

  private async office(data: Uint8Array, isWord: boolean) {
    const { unzipSync, strFromU8 } = await import('fflate')
    let unpacked = 0
    let count = 0
    const zip = unzipSync(data, { filter(entry) {
      if (isWord ? entry.name !== 'word/document.xml' :
           !/^ppt\/(slides\/slide\d+\.xml|presentation\.xml|_rels\/presentation\.xml\.rels)$/.test(entry.name)) return false
      unpacked += entry.originalSize
      if (unpacked > 32 * 1024 * 1024 || ++count > 502) throw new SourceError('Nội dung giải nén quá lớn. Vui lòng tách tệp.')
      return true
    }})
    function xml(path: string) {
      const text = strFromU8(zip[path])
      if (text.includes('<!DOCTYPE')) throw new SourceError('Tệp Office có cấu trúc XML không được hỗ trợ.')
      const doc = new DOMParser().parseFromString(text, 'application/xml')
      if (doc.querySelector('parsererror')) throw new SourceError('Tệp Office bị lỗi. Vui lòng lưu lại tệp rồi thử lại.')
      return doc
    }
    function content(path: string) {
      return Array.from(xml(path).getElementsByTagNameNS('*', 'p'), p =>
        Array.from(p.getElementsByTagNameNS('*', 't'), node => node.textContent).join('')
      ).join('\n')
    }
    if (isWord) {
      this.chunks(content('word/document.xml'))
      return
    }
    // PowerPoint reorder operations change presentation relationships, not part names.
    const targets = new Map(Array.from(xml('ppt/_rels/presentation.xml.rels')
      .getElementsByTagNameNS('*', 'Relationship'), node =>
        [node.getAttribute('Id'), node.getAttribute('Target') || '']))
    const slides = xml('ppt/presentation.xml').getElementsByTagNameNS('*', 'sldId')
    for (const slide of Array.from(slides)) {
      const id = Array.from(slide.attributes).find(a => a.localName === 'id' && a.namespaceURI)?.value
      const target = id && targets.get(id)?.match(/(?:^|\/)slides\/slide\d+\.xml$/)?.[0]
      this.add(target ? content('ppt/' + target.replace(/^\//, '')) : '')
    }
  }

  async extract(file: File) {
    const ext = fileExtension(file.name, file.size)
    try {
      const data = new Uint8Array(await file.arrayBuffer())
      if (ext === 'pdf') await this.pdf(data)
      else if (ext === 'pptx' || ext === 'docx') await this.office(data, ext === 'docx')
      else this.chunks(new TextDecoder('utf-8', {fatal: true}).decode(data))
      checkPages(this.pages)
      return this.pages
    } catch (error) {
      if (error instanceof SourceError) throw error
      throw new SourceError('Không đọc được ' + file.name + '. Hãy kiểm tra định dạng hoặc xuất sang PDF có lớp văn bản.')
    }
  }
}

export async function uploadFile(file: File): Promise<Doc> {
  const pages = await new SourceExtractor().extract(file)
  const form = new FormData()
  form.append('file', file)
  form.append('name', file.name)
  form.append('pages', JSON.stringify(pages))
  const res = await fetch('/api/files', {method: 'POST', body: form})
  const data = await res.json().catch(() => null) as Doc | {error:string} | null
  if (!res.ok || !data || !('id' in data)) throw new Error((data && 'error' in data && data.error) || 'Tải tài liệu thất bại. Kiểm tra đăng nhập và kết nối mạng.')
  return data
}
