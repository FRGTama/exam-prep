import test from 'node:test'
import assert from 'node:assert/strict'
import { runtime } from './runtime.js'

const read = async result => {
  const res = await result
  const data = await res.json()
  assert.ok(res.ok, 'HTTP ' + res.status + ' ' + JSON.stringify(data))
  return data
}
function newCourse(doc) {
  const lesson = title => ({title,goal:'Study',variants:[],attempts:[],chat:[]})
  return {
    id:'test-course',title:'Practice',project:'Math',tags:['review'],favorite:true,
    sources:doc ? [doc.id] : [],prompt:'Use simple examples.',cover:0,current:0,
    lessons:[lesson('Lesson A'),lesson('Lesson B')],updated:1,revision:-1,
  }
}

test('Preferences survive a new login, reject stale changes and stay owner-scoped', async t => {
  const {session} = runtime(t)
  const first = session('one')
  const original = await read(first.get())
  const other = await read(session('two').get())
  const saved = await read(first.change({
    prefs:{...original.prefs,projects:['Math'],prompt:'Short quizzes'}
  }))
  assert.equal(saved.revision,original.prefs.revision + 1)
  assert.equal((await first.change({prefs:original.prefs})).status,409)
  assert.deepEqual((await read(session('one').get())).prefs,saved)
  assert.deepEqual((await read(session('two').get())).prefs,other.prefs)
})

test('Course progress, mistakes, chat and current slide resume without overwriting later attempts', async t => {
  const {session} = runtime(t)
  const owner = session('one'), other = session('two')
  await read(owner.get())
  await read(other.get())
  const course = newCourse()
  const created = await read(owner.change({course}))
  assert.equal(created.revision,0)
  assert.equal((await owner.change({course})).status,409)
  assert.equal((await other.change({course:created})).status,409)
  assert.equal((await other.change({remove:created.id,revision:0})).status,409)
  const updated = structuredClone(created)
  updated.current = 1
  updated.lessons[0].attempts = [
    {q:0,answer:1,ok:false,at:1},
    {q:0,answer:3,ok:true,at:2}
  ]
  updated.lessons[0].chat = [
    {role:'user',text:'Example?'},{role:'assistant',text:'One plus one gives two.'}
  ]
  const saved = await read(owner.change({course:updated}))
  assert.equal(saved.revision,1)
  assert.equal((await owner.change({course:created})).status,409)
  assert.equal((await owner.change({remove:created.id,revision:0})).status,409)
  const lookup = async s => (await read(s.get())).courses.find(c=>c.id===created.id)
  assert.deepEqual(await lookup(session('one')),{...updated,revision:1})
  assert.equal(await lookup(other),undefined)
  // Two owners can use the same local ID without colliding.
  await read(other.change({course}))
  await read(owner.change({remove:created.id,revision:saved.revision}))
  assert.equal(await lookup(session('one')),undefined)
  assert.deepEqual(await lookup(session('two')),created)
})

test('Uploaded source pages and original bytes survive login, foreign access is denied and linked deletion is blocked', async t => {
  const {session,blobs} = runtime(t)
  const owner = session('one'), other = session('two')
  await read(owner.get())
  const body = 'Khái niệm '.repeat(500) + '\nKết luận'
  const doc = await owner.upload(new File([body],'Ôn tập.md'))
  assert.equal(doc.pages,2)
  const restored = session('one')
  assert.deepEqual((await read(restored.get())).docs.find(d=>d.id===doc.id),doc)
  assert.equal((await read(other.get())).docs.some(d=>d.id===doc.id),false)
  assert.equal((await other.read(doc.id)).status,404)
  assert.equal((await other.read(doc.id,1)).status,404)
  assert.equal((await other.remove(doc.id)).status,404)
  assert.equal((await restored.read(doc.id,0)).status,400)
  assert.equal((await restored.read(doc.id,3)).status,400)
  assert.match((await read(restored.read(doc.id,2))).text,/Kết luận$/)
  assert.equal(await (await restored.read(doc.id)).text(),body)
  const course = await read(restored.change({course:newCourse(doc)}))
  assert.equal((await restored.remove(doc.id)).status,409)
  await read(restored.change({remove:course.id,revision:course.revision}))
  await read(restored.remove(doc.id))
  assert.equal((await owner.read(doc.id)).status,404)
  assert.equal(blobs.size,0)
})

test('Invalid input fails before saving anything', async t => {
  const {session,blobs} = runtime(t)
  const s = session('one')
  await assert.rejects(s.upload(new File([' '],'empty.txt')), /OCR/)
  await assert.rejects(s.upload(new File(['abc'],'unknown.xls')), /PDF/)
  await assert.rejects(s.upload(new File(['a'.repeat(1_000_001)],'large.txt')), /triệu/)
  assert.equal(blobs.size,0)
  assert.equal((await s.change({course:{...newCourse(),current:2}})).status,400)
})

test('Upload uses known-length bytes, recovers from a partial R2 write and removes SQLite parts', async t => {
  const {session,env,blobs,sqlite} = runtime(t)
  const user = session('one')
  const put = env.BUCKET.put
  let binary = false
  env.BUCKET.put = async (key, data) => {
    if (key.endsWith('/pages')) throw new Error('storage offline')
    binary = data instanceof ArrayBuffer
    await put(key, data)
  }
  const text = 'Đại học 📚 '.repeat(41000)
  const doc = await user.upload(new File([text], 'Giáo trình.txt'))
  assert.equal(binary,true)
  assert.equal(blobs.size,0)
  const count = () => sqlite.prepare('SELECT count(*) AS n FROM document_parts').get().n
  assert.ok(count() > 2)
  const later = session('one')
  assert.equal(await (await later.read(doc.id)).text(),text)
  assert.match((await read(later.read(doc.id,1))).text,/Đại học 📚/)
  assert.equal((await session('two').read(doc.id,1)).status,404)
  assert.equal((await session('two').remove(doc.id)).status,404)
  const course = await read(later.change({course:newCourse(doc)}))
  assert.equal((await later.remove(doc.id)).status,409)
  await read(later.change({remove:course.id,revision:course.revision}))
  await read(later.remove(doc.id))
  assert.equal(count(),0)
})

test('Missing bucket and failed D1 batch never create an incomplete document', async t => {
  const {session,env,sqlite}=runtime(t)
  delete env.BUCKET
  const user=session('one')
  const file=new File(['Deep learning'], 'notes.txt')
  const ok=await user.upload(file)
  assert.equal(await (await user.read(ok.id)).text(),'Deep learning')
  await read(user.remove(ok.id))
  sqlite.exec("CREATE TRIGGER fail_pages BEFORE INSERT ON document_parts WHEN NEW.kind = 'pages' BEGIN SELECT RAISE(ABORT, 'offline'); END")
  await assert.rejects(user.upload(file),/DOC-DB/)
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM documents').get().n,0)
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM document_parts').get().n,0)
})

test('Failed metadata insert cleans up both uploaded objects', async t => {
  const {session,sqlite,blobs}=runtime(t)
  sqlite.exec("CREATE TRIGGER fail_metadata BEFORE INSERT ON documents BEGIN SELECT RAISE(ABORT, 'offline'); END")
  await assert.rejects(session('one').upload(new File(['Lecture notes'],'class.md')),/DOC-DB/)
  assert.equal(blobs.size,0)
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM documents').get().n,0)
})
