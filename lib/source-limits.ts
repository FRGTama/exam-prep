export const maxSourceBytes = 20 * 1024 * 1024
export const maxSourcePages = 500
export const maxSourceChars = 1_000_000

export class SourceError extends Error {}

export function fileExtension(name: string, bytes: number) {
  const ext = name.match(/\.(pdf|pptx|docx|txt|md)$/i)?.[1]?.toLowerCase()
  if (!ext) throw new SourceError('Chọn tài liệu PDF, PPTX, DOCX, TXT hoặc Markdown (.md).')
  if (!bytes) throw new SourceError('Tệp trống. Vui lòng chọn tài liệu có nội dung.')
  if (bytes > maxSourceBytes) throw new SourceError('Tệp lớn hơn 20 MB. Hãy chia thành các phần nhỏ hơn.')
  return ext
}

export function checkLimits(count: number, chars: number) {
  if (count > maxSourcePages || chars > maxSourceChars) {
    throw new SourceError('Tối đa 500 trang và 1 triệu ký tự mỗi tệp. Hãy chia nhỏ tài liệu.')
  }
}

export function checkPages(input: unknown): asserts input is string[] {
  if (!Array.isArray(input) || !input.every(item => typeof item === 'string')) {
    throw new SourceError('Văn bản trích xuất không hợp lệ.')
  }
  checkLimits(input.length, input.reduce((total, page) => total + page.length, 0))
  if (!input.some(page => page.trim())) {
    throw new SourceError('Không đọc được văn bản. Nếu là bản quét, hãy nhận dạng chữ (OCR) rồi tải lại.')
  }
}
