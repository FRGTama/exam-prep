import test from 'node:test'
import assert from 'node:assert/strict'
import { runtime } from './runtime.js'

// Construct a small valid PDF locally. No source materials or account data.
function fixture(text) {
  const stream = text ? 'BT /F1 12 Tf 40 500 Td (' + text + ') Tj ET\n' : ''
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + 'endstream',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ]
  let data = '%PDF-1.4\n'
  let xref = 'xref\n0 6\n0000000000 65535 f \n'
  objects.forEach((obj, i) => {
    xref += String(data.length).padStart(10,'0') + ' 00000 n \n'
    data += (i+1) + ' 0 obj\n' + obj + '\nendobj\n'
  })
  return new File([data + xref + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + data.length + '\n%%EOF\n'], 'Đề cương môn học.pdf', {type:'application/pdf'})
}

// This file runs in an isolated node:test process. Remove native support
// before the first lazy import, as on browsers with older JS engines.
const proto = Uint8Array.prototype
const original = Object.getOwnPropertyDescriptor(proto,'toHex')
test.after(() => {
  if (original) Object.defineProperty(proto,'toHex',original)
  else delete proto.toHex
})
delete proto.toHex

test('PDF upload, storage and page retrieval without native Uint8Array.toHex', async t => {
  const {session}=runtime(t)
  const doc=await session('reader').upload(fixture('Deep Learning CO3133'))
  assert.equal(doc.pages,1)
  const res=await session('reader').read(doc.id,1)
  assert.equal((await res.json()).text,'Deep Learning CO3133')
})

test('Blank and malformed PDFs have separate messages and leave storage untouched', async t=>{
  const {session,blobs}=runtime(t)
  const user=session('student')
  await assert.rejects(user.upload(fixture('')),/OCR/)
  await assert.rejects(user.upload(new File(['not a PDF'], 'invalid.pdf')),/định dạng PDF/)
  assert.equal(blobs.size,0)
})
