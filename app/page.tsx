'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  BookOpen,
  Plus,
  FolderClosed,
  Search,
  LayoutGrid,
  Bookmark,
  LibraryBig,
  Settings2,
  LogOut,
  X,
  Play,
  PanelsTopLeft,
  Ellipsis,
  Download,
  FileText,
  Trash2,
  List,
  Pencil,
  CloudUpload,
  LoaderCircle,
  ChevronDown,
  Menu,
  ArrowDownWideNarrow,
  CircleHelp,
  BookOpenCheck,
  LayoutDashboard,
} from 'lucide-react'
import type { Course, Doc, State, Prefs } from '@/lib/types'
import { defaultPrompt, completed, percent } from '@/lib/types'
import { askAI, AIConnect, disconnectAI } from '@/lib/ai-client'
import { uploadFile } from '@/lib/files'
import HeroArt from './HeroArt'
import Reader from './Reader'
import Art from './Art'
type Mode = 'home' | 'all' | 'docs' | 'star' | 'project'
type Modal =
  | 'new'
  | 'edit'
  | 'project'
  | 'settings'
  | 'files'
  | 'delete'
  | 'doc'
  | 'removeDoc'
  | 'rename'
  | 'removeProject'
  | 'logout'
  | 'help'
  | ''
const navigation = [
  ['home', 'Tổng quan', LayoutDashboard],
  ['all', 'Bài giảng', BookOpen],
  ['docs', 'Thư viện', LibraryBig],
  ['star', 'Đã lưu', Bookmark],
] as const
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll('đ', 'd')
const pretty = (n: number) =>
  n < 1024
    ? 'Dưới 1 KB'
    : n < 1048576
      ? Math.round(n / 1024) + ' KB'
      : (n / 1048576).toFixed(1) + ' MB'
async function api<T = State>(data?: object): Promise<T> {
  const res = await fetch(
    '/api/workspace',
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : { cache: 'no-store' },
  )
  const body = (await res.json()) as T & { error?: string }
  if (!res.ok) throw Error(body.error || 'Chưa thể kết nối máy chủ.')
  return body
}
function Brand() {
  return (
    <div className="brand">
      <img src="/favicon.svg" alt="" width={36} />
      Luma
    </div>
  )
}
function ModalBox({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    let d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      className="box"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      aria-label={title}
    >
      <div className="boxin">
        <div className="flex">
          <h2>{title}</h2>
          <button aria-label="Đóng" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export default function Page() {
  const [state, set] = useState<State>(),
    [fail, setFail] = useState(''),
    [mode, modeTo] = useState<Mode>('home'),
    [project, filter] = useState(''),
    [search, query] = useState(''),
    [sort, sortBy] = useState('recent'),
    [grid, toggle] = useState(true)
  const [read, open] = useState(''),
    [menu, setMenu] = useState(false),
    [modal, show] = useState<Modal>(''),
    [busy, wait] = useState(''),
    [error, warn] = useState(''),
    [toast, say] = useState(''),
    [showHelp, help] = useState(false)
  const [draft, edit] = useState<Course>(),
    [tags, tag] = useState(''),
    [person, changePerson] = useState(''),
    [newName, changeName] = useState(''),
    [doc, focusDoc] = useState<Doc>(),
    [preview, setPreview] = useState(''),
    [pg, page] = useState(1)
  const input = useRef<HTMLInputElement>(null),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  function notify(s: string) {
    say(s)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => say(''), 4500)
  }
  useEffect(() => {
    api()
      .then(set)
      .catch((e) => setFail(e.message))
    function key(e: KeyboardEvent) {
      if (
        e.key.toLowerCase() === 'k' &&
        (e.metaKey || e.ctrlKey) &&
        input.current
      ) {
        e.preventDefault()
        input.current.focus()
      }
    }
    function pop() {
      open('')
      show('')
    }
    window.addEventListener('keydown', key)
    window.addEventListener('popstate', pop)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('popstate', pop)
    }
  }, [])
  useEffect(() => {
    if (modal !== 'doc' || !doc) return
    let live = true
    setPreview('Đang tải…')
    fetch('/api/files?id=' + doc.id + '&page=' + pg)
      .then((r) => r.json() as Promise<{ text: string; error: string }>)
      .then((v) => {
        if (live) setPreview(v.text ?? v.error)
      })
      .catch(() => {
        if (live) setPreview('Không thể đọc tài liệu.')
      })
    return () => {
      live = false
    }
  }, [modal, doc, pg])
  if (!state)
    return (
      <div className="waiting">
        <Brand />
        {fail ? (
          <>
            <p>{fail}</p>
            <a
              className="primary"
              href="/signin-with-chatgpt?return_to=%2F"
              target="_top"
            >
              Đăng nhập với ChatGPT
            </a>
            <button className="secondary" onClick={() => location.reload()}>
              Tải lại
            </button>
          </>
        ) : (
          <LoaderCircle className="spin" />
        )}
      </div>
    )
  const { courses, docs, prefs, name, email } = state
  const active = courses.find((c) => c.id === read)
  const projects = Array.from(
    new Set([
      ...prefs.projects,
      ...courses.map((c) => c.project).filter(Boolean),
    ]),
  )
  const sorted = [...courses].sort((a, b) => b.updated - a.updated)
  const list = sorted.filter(
    (c) =>
      (mode !== 'project' || c.project === project) &&
      (mode !== 'star' || c.favorite) &&
      norm(
        [c.title, c.project, ...c.tags, ...c.lessons.map((l) => l.title)].join(
          ' ',
        ),
      ).includes(norm(search.trim())),
  )
  if (sort === 'az') list.sort((a, b) => a.title.localeCompare(b.title, 'vi'))
  if (sort === 'progress') list.sort((a, b) => percent(b) - percent(a))
  const hero =
    mode === 'home' && !search.trim()
      ? sorted.find((c) => percent(c) < 100) || sorted[0]
      : undefined
  const cards = list.filter((c) => c.id !== hero?.id)
  const documents = docs.filter((d) => norm(d.name).includes(norm(search)))
  const loading = !!busy
  function dialog(m: Modal) {
    warn('')
    show(m)
    setMenu(false)
  }
  function go(m: Mode, p = '') {
    modeTo(m)
    filter(p)
    query('')
    setMenu(false)
    dialog('')
    window.scrollTo(0, 0)
  }
  async function run(label: string, fn: () => Promise<void>) {
    if (busy) return
    wait(label)
    warn('')
    try {
      await fn()
    } catch (e) {
      if (modal === 'new' && String(e).includes('ChatGPT')) help(true)
      const msg = e instanceof Error ? e.message : 'Có lỗi xảy ra. Hãy thử lại.'
      if (modal) warn(msg)
      else notify(msg)
    } finally {
      wait('')
    }
  }
  async function save(c: Course) {
    const saved: Course = await api<Course>({ course: c })
    set(
      (prev) =>
        prev && {
          ...prev,
          courses: [saved, ...prev.courses.filter((k) => k.id !== c.id)],
        },
    )
  }
  async function changePrefs(v: Prefs) {
    const updated = await api<Prefs>({ prefs: v })
    set((prev) => prev && { ...prev, prefs: updated })
  }
  function openCourse(c: Course) {
    window.history.pushState({}, '', '#lesson')
    open(c.id)
    setMenu(false)
    dialog('')
  }
  function settings() {
    changePerson(prefs.prompt)
    dialog('settings')
  }
  function create(docId?: string) {
    edit({
      id: crypto.randomUUID(),
      title: '',
      tags: [],
      project: project || '',
      favorite: false,
      revision: -1,
      current: 0,
      prompt: '',
      cover: courses.length % 4,
      lessons: [],
      sources: docId ? [docId] : [],
      updated: Date.now(),
    })
    tag('')
    dialog('new')
  }
  function update(p: Partial<Course>) {
    edit((d) => d && { ...d, ...p })
  }
  function selectDoc(id: string) {
    if (draft)
      update({
        sources: draft.sources.includes(id)
          ? draft.sources.filter((x) => x !== id)
          : [...draft.sources, id],
      })
  }
  function upload(files: FileList | null) {
    if (!files?.length) return
    const all = Array.from(files)
    run('Đang đọc tài liệu…', async () => {
      for (const file of all) {
        wait('Đang đọc ' + file.name)
        const d = await uploadFile(file)
        set((prev) => prev && { ...prev, docs: [d, ...prev.docs] })
        if (modal === 'new')
          edit((c) => c && { ...c, sources: [...c.sources, d.id] })
      }
      if (modal === 'files') dialog('')
      notify('Đã thêm ' + all.length + ' tài liệu vào thư viện.')
    })
  }
  function submit() {
    if (!draft) return
    const c = {
      ...draft,
      title: draft.title.trim(),
      tags: [
        ...new Set(
          tags
            .split(',')
            .map((v) => v.trim())
            .filter(Boolean),
        ),
      ],
      updated: Date.now(),
    }
    run(modal === 'new' ? 'Đang thiết kế mục lục…' : 'Đang lưu…', async () => {
      if (!c.title) throw Error('Nhập tên bài giảng.')
      if (c.tags.length > 24 || c.tags.some((t) => t.length > 180))
        throw Error('Dùng tối đa 24 thẻ, mỗi thẻ không quá 180 ký tự.')
      if (modal === 'new') {
        c.lessons = await askAI('outline', c, 0)
        await save(c)
        const saved = { ...c, revision: 0 }
        wait('Đang soạn bài đầu tiên…')
        try {
          const slide = await askAI('slide', saved, 0)
          await save({
            ...saved,
            lessons: saved.lessons.map((l, i) => (i ? l : { ...l, slide })),
          })
        } catch (e) {
          notify('Đã lưu mục lục. ' + (e as Error).message)
        }
        go('home')
        openCourse(saved)
      } else {
        await save(c)
        dialog('')
        notify('Đã lưu thay đổi.')
      }
    })
  }
  function projectAction() {
    run('Đang lưu…', async () => {
      const target = modal === 'removeProject' ? '' : newName.trim()
      if (!target && modal !== 'removeProject')
        throw Error('Hãy nhập tên dự án.')
      if (
        target &&
        projects.some(
          (n) =>
            norm(n) === norm(target) && !(n === project && modal === 'rename'),
        )
      )
        throw Error('Dự án này đã tồn tại.')
      if (modal !== 'project') {
        for (const c of courses.filter((c) => c.project === project))
          await save({ ...c, project: target })
      }
      await changePrefs({
        ...prefs,
        projects:
          modal === 'project'
            ? [...projects, target]
            : projects.map((n) => (n === project ? target : n)).filter(Boolean),
      })
      go(target ? 'project' : 'all', target)
    })
  }
  function favorite(c: Course) {
    run('Đang lưu…', () => save({ ...c, favorite: !c.favorite }))
  }
  const btnNew = (
    <button className="primary" onClick={() => create()}>
      <Plus />
      Tạo bài giảng
    </button>
  )
  const uploadArea = (
    <label
      className="drop"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        upload(e.dataTransfer.files)
      }}
    >
      <CloudUpload size={26} />
      <b>Kéo tệp vào đây hoặc chọn từ thiết bị</b>
      <small>PDF, PPTX, DOCX, TXT, MD · Tối đa 20 MB/tệp</small>
      <input
        hidden
        type="file"
        multiple
        accept=".pdf,.pptx,.docx,.txt,.md"
        disabled={loading}
        onChange={(e) => {
          upload(e.target.files)
          e.target.value = ''
        }}
      />
    </label>
  )
  const heading =
    mode === 'home'
      ? 'Góc học tập'
      : mode === 'project'
        ? project
        : navigation.find((t) => t[0] === mode)?.[1]
  const modalNames = {
    new: 'Tạo bài giảng',
    edit: 'Chỉnh sửa bài giảng',
    settings: 'Cài đặt',
    project: 'Tạo dự án',
    rename: 'Đổi tên dự án',
    delete: 'Xóa bài giảng?',
    files: 'Thêm tài liệu',
    doc: doc?.name || '',
    removeDoc: 'Xóa tài liệu?',
    removeProject: 'Xóa dự án?',
    logout: 'Đăng xuất khỏi Luma?',
    help: 'Hướng dẫn nhanh',
    '': '',
  }
  const title = hero?.lessons[hero.current]
  const started =
    hero &&
    (hero.current > 0 ||
      hero.lessons.some((l) => l.attempts.length || l.chat.length))
  const searchBox = (
    <div className="search">
      <Search />
      <input
        type="search"
        placeholder={mode === 'docs' ? 'Tìm tài liệu…' : 'Tìm bài giảng, thẻ…'}
        aria-label="Tìm kiếm"
        value={search}
        ref={input}
        onChange={(e) => query(e.target.value)}
      />
      {!search && <kbd>Ctrl K</kbd>}
    </div>
  )
  return (
    <>
      {active ? (
        <Reader
          key={active.id}
          course={active}
          docs={docs}
          save={save}
          onBack={() => {
            history.back()
            open('')
          }}
          notify={notify}
          onAI={settings}
        />
      ) : (
        <div className="shell">
          {menu && (
            <button
              className="shade"
              aria-label="Đóng menu"
              onClick={() => setMenu(false)}
            />
          )}
          <aside className={'sidebar ' + (menu ? 'expanded' : '')}>
            <Brand />
            <nav>
              {navigation.map(([m, label, Icon]) => (
                <button
                  key={m}
                  onClick={() => go(m)}
                  className={mode === m ? 'selected' : ''}
                >
                  <Icon />
                  {label}
                </button>
              ))}
            </nav>
            <div className="projectHead">
              <span>Dự án</span>
              <button
                className="icon"
                aria-label="Tạo dự án"
                title="Tạo dự án"
                onClick={() => {
                  changeName('')
                  dialog('project')
                }}
              >
                <Plus />
              </button>
            </div>
            <nav className="projects">
              {projects.map((p, i) => (
                <button
                  key={p}
                  className={
                    mode === 'project' && project === p ? 'selected' : ''
                  }
                  onClick={() => go('project', p)}
                >
                  <FolderClosed
                    fill={['#dfd8ff', '#c6eee8', '#ffdfbd'][i % 3]}
                    color={['#8669e8', '#3da591', '#d39355'][i % 3]}
                  />
                  <span>{p}</span>
                </button>
              ))}
            </nav>
            <div className="sideBottom">
              <nav>
                <button onClick={() => dialog('help')}>
                  <CircleHelp />
                  Hướng dẫn
                </button>
                <button onClick={settings}>
                  <Settings2 />
                  Cài đặt
                </button>
              </nav>
              <div className="user">
                <b>
                  {(name.split('@')[0].split(' ').pop() ||
                    'L')[0].toUpperCase()}
                </b>
                <span>
                  <strong>{name.split('@')[0]}</strong>
                  <small>{email}</small>
                </span>
                <button
                  className="icon"
                  onClick={() => dialog('logout')}
                  title="Đăng xuất"
                  aria-label="Đăng xuất"
                >
                  <LogOut />
                </button>
              </div>
            </div>
          </aside>
          <main className="workspace">
            <div className="top">
              <button
                className="icon mobile"
                aria-label="Mở menu"
                onClick={() => setMenu(true)}
              >
                <Menu />
              </button>
              <h1>{heading}</h1>
              {searchBox}
              {mode === 'docs' ? (
                <button className="primary" onClick={() => dialog('files')}>
                  <CloudUpload />
                  Tải tài liệu
                </button>
              ) : (
                btnNew
              )}
            </div>
            {mode === 'project' && (
              <div className="projecttools">
                <button
                  onClick={() => {
                    changeName(project)
                    dialog('rename')
                  }}
                >
                  <Pencil />
                  Đổi tên
                </button>
                <button onClick={() => dialog('removeProject')}>
                  <Trash2 />
                  Xóa dự án
                </button>
              </div>
            )}
            {hero && title && (
              <section className="feature">
                <HeroArt />
                <div className="copy">
                  <div className="eyebrow">
                    <BookOpenCheck />
                    {started
                      ? 'Tiếp tục học'
                      : hero.id.startsWith('demo-')
                        ? 'Bài giảng mẫu'
                        : 'Bài giảng mới'}
                  </div>
                  <h2>{hero.title}</h2>
                  <div className="sub">
                    Bài {hero.current + 1}/{hero.lessons.length} <span>·</span>{' '}
                    {title.title}
                  </div>
                  <div className="track">
                    <progress
                      value={completed(hero)}
                      max={hero.lessons.length}
                    />
                    <b>{percent(hero)}%</b>
                  </div>
                  <button className="primary" onClick={() => openCourse(hero)}>
                    <Play size={16} fill="currentColor" />
                    {percent(hero) === 100
                      ? 'Xem lại'
                      : started
                        ? 'Học tiếp'
                        : 'Bắt đầu học'}
                  </button>
                </div>
              </section>
            )}
            {mode === 'docs' ? (
              <>
                <div className="sectionHead">
                  <h2>
                    Tài liệu <span>{documents.length}</span>
                  </h2>
                </div>
                <div className="docs">
                  {documents.map((d) => (
                    <div className="docrow" key={d.id}>
                      <button
                        className="docTitle"
                        onClick={() => {
                          focusDoc(d)
                          page(1)
                          dialog('doc')
                        }}
                      >
                        <FileText />
                        <span>
                          <b>{d.name}</b>
                          <small>
                            {d.pages} trang · {pretty(d.size)}
                          </small>
                        </span>
                      </button>
                      <button
                        className="icon"
                        aria-label="Tạo bài từ tài liệu"
                        title="Tạo bài từ tài liệu"
                        onClick={() => create(d.id)}
                      >
                        <Plus />
                      </button>
                      <a
                        className="icon"
                        title="Tải về"
                        aria-label="Tải về"
                        href={'/api/files?id=' + d.id}
                        download
                      >
                        <Download />
                      </a>
                      {!d.id.startsWith('demo-') && (
                        <button
                          className="icon"
                          title="Xóa tài liệu"
                          aria-label="Xóa tài liệu"
                          onClick={() => {
                            focusDoc(d)
                            dialog('removeDoc')
                          }}
                        >
                          <Trash2 />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {!documents.length && (
                  <div className="empty">Không tìm thấy tài liệu.</div>
                )}
              </>
            ) : (
              <>
                <div className="sectionHead">
                  <h2>
                    {search
                      ? 'Kết quả tìm kiếm'
                      : mode === 'star'
                        ? 'Đã đánh dấu'
                        : hero
                          ? 'Bài giảng khác'
                          : 'Tất cả bài giảng'}{' '}
                    <span>{cards.length}</span>
                  </h2>
                  <div className="filters">
                    <label className="sort">
                      <ArrowDownWideNarrow />
                      <select
                        aria-label="Sắp xếp"
                        value={sort}
                        onChange={(e) => sortBy(e.target.value)}
                      >
                        <option value="recent">Gần đây</option>
                        <option value="az">Tên A–Z</option>
                        <option value="progress">Tiến độ</option>
                      </select>
                      <ChevronDown />
                    </label>
                    <div className="switch">
                      <button
                        className={grid ? 'current' : ''}
                        title="Dạng lưới"
                        aria-label="Dạng lưới"
                        onClick={() => toggle(true)}
                      >
                        <LayoutGrid />
                      </button>
                      <button
                        aria-label="Dạng danh sách"
                        title="Dạng danh sách"
                        className={!grid ? 'current' : ''}
                        onClick={() => toggle(false)}
                      >
                        <List />
                      </button>
                    </div>
                  </div>
                </div>
                <div className={grid ? 'deck' : 'deck rows'}>
                  {cards.map((c) => (
                    <article key={c.id} className={'card theme' + c.cover}>
                      <button
                        className="coverOpen"
                        aria-label={'Mở ' + c.title}
                        onClick={() => openCourse(c)}
                      />
                      <div className="illustration">
                        <Art cover={c.cover} />
                      </div>
                      <button
                        className={'saveIcon ' + (c.favorite ? 'filled' : '')}
                        title={c.favorite ? 'Bỏ lưu' : 'Lưu bài giảng'}
                        aria-label={c.favorite ? 'Bỏ lưu' : 'Lưu bài giảng'}
                        onClick={() => favorite(c)}
                      >
                        <Bookmark fill={c.favorite ? 'currentColor' : 'none'} />
                      </button>
                      <div className="details">
                        <div className="cardHead">
                          <small>
                            <FolderClosed />
                            {c.project || 'Chưa phân loại'}
                          </small>
                          <button
                            className="icon"
                            aria-label={'Chỉnh sửa ' + c.title}
                            onClick={() => {
                              edit(c)
                              tag(c.tags.join(', '))
                              dialog('edit')
                            }}
                          >
                            <Ellipsis />
                          </button>
                        </div>
                        <h3>{c.title}</h3>
                        <div className="tags">
                          {c.tags.map((t) => (
                            <span key={t}>{t}</span>
                          ))}
                        </div>
                        <div className="meta">
                          <span>
                            <PanelsTopLeft />
                            {c.lessons.length} bài học
                          </span>
                          <b>{percent(c)}%</b>
                        </div>
                        <progress max={c.lessons.length} value={completed(c)} />
                      </div>
                    </article>
                  ))}
                </div>
                {!cards.length && !hero && (
                  <div className="empty">
                    <BookOpen />
                    {search
                      ? 'Không có kết quả. Thử tên bài hoặc thẻ khác.'
                      : mode === 'star'
                        ? 'Bấm biểu tượng đánh dấu trên bài giảng để lưu vào đây.'
                        : 'Chưa có bài giảng nào trong mục này.'}
                    {search ? (
                      <button className="secondary" onClick={() => query('')}>
                        Xóa tìm kiếm
                      </button>
                    ) : mode === 'star' ? (
                      <button className="secondary" onClick={() => go('all')}>
                        Xem bài giảng
                      </button>
                    ) : (
                      btnNew
                    )}
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      )}
      {modal && (
        <ModalBox
          key={modal}
          title={modalNames[modal]}
          close={() => {
            if (!loading) dialog('')
          }}
        >
          {modal === 'settings' && (
            <>
              <h3>Kết nối AI</h3>
              <AIConnect />
              <label>
                Hướng dẫn giảng dạy mặc định
                <textarea
                  rows={5}
                  maxLength={6000}
                  value={person}
                  onChange={(e) => changePerson(e.target.value)}
                />
              </label>
              <div className="flex">
                <button
                  className="secondary"
                  onClick={() => changePerson(defaultPrompt)}
                >
                  Khôi phục mặc định
                </button>
                <button
                  disabled={loading}
                  className="primary"
                  onClick={() =>
                    run('Đang lưu…', async () => {
                      await changePrefs({ ...prefs, prompt: person })
                      dialog('')
                      notify('Đã lưu cài đặt.')
                    })
                  }
                >
                  Lưu cài đặt
                </button>
              </div>
            </>
          )}
          {modal === 'help' && (
            <>
              <p>
                Mở một bài mẫu để học ngay. Mỗi bài có ví dụ, kiến thức chính,
                bài giải và câu hỏi. Trả lời đúng để ghi nhận hoàn thành.
              </p>
              <p>
                Để học từ tài liệu riêng, kết nối ChatGPT trong Cài đặt. Chọn
                Tạo bài giảng, chọn nguồn rồi mô tả mục tiêu. Luma soạn mục lục
                và bài đầu tiên. Những bài tiếp theo được soạn khi bạn mở, dựa
                trên câu trả lời trước đó.
              </p>
              <p>
                Hồ sơ được tạo khi đăng nhập lần đầu. Luma lưu bài học, câu trả
                lời và cuộc trò chuyện theo tài khoản. Đăng nhập lại để tiếp
                tục.
              </p>
              <button className="primary" onClick={settings}>
                Mở cài đặt
              </button>
            </>
          )}
          {modal === 'logout' && (
            <>
              <p>
                Bài giảng và tiến độ vẫn được lưu theo tài khoản. Kết nối AI
                trên trình duyệt này cũng sẽ được ngắt.
              </p>
              <button
                className="primary"
                onClick={() =>
                  run('Đang đăng xuất…', async () => {
                    await disconnectAI()
                    window.open('/signout-with-chatgpt?return_to=%2F', '_top')
                  })
                }
              >
                Đăng xuất
              </button>
            </>
          )}
          {(modal === 'new' || modal === 'edit') && draft && (
            <>
              <label>
                Tên bài giảng
                <input
                  maxLength={180}
                  autoFocus
                  placeholder="Ví dụ: Ôn thi Học sâu"
                  value={draft.title}
                  onChange={(e) => update({ title: e.target.value })}
                />
              </label>
              <div className="formPair">
                <label>
                  Dự án
                  <select
                    value={draft.project}
                    onChange={(e) => update({ project: e.target.value })}
                  >
                    <option value="">Chưa phân loại</option>
                    {projects.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Thẻ
                  <input
                    placeholder="CNN, ôn thi"
                    value={tags}
                    onChange={(e) => tag(e.target.value)}
                  />
                </label>
              </div>
              {modal === 'new' && (
                <>
                  <div className="flex">
                    <b>Tài liệu nguồn ({draft.sources.length}/12)</b>
                  </div>
                  {uploadArea}
                  <div className="checks">
                    {docs.map((d) => (
                      <label key={d.id}>
                        <input
                          type="checkbox"
                          checked={draft.sources.includes(d.id)}
                          onChange={() => selectDoc(d.id)}
                        />
                        <span>{d.name}</span>
                        <small>{d.pages} tr.</small>
                      </label>
                    ))}
                  </div>
                </>
              )}
              <label>
                Yêu cầu riêng cho gia sư
                <textarea
                  maxLength={6000}
                  placeholder="Mình mới bắt đầu. Hãy ưu tiên các dạng bài tính trong đề cũ…"
                  rows={3}
                  value={draft.prompt}
                  onChange={(e) => update({ prompt: e.target.value })}
                />
              </label>
              {modal === 'new' && (
                <details
                  open={showHelp}
                  onToggle={(e) => help(e.currentTarget.open)}
                >
                  <summary>Kết nối ChatGPT để tạo bài</summary>
                  <AIConnect />
                </details>
              )}
              {error && (
                <div className="err" role="alert">
                  {error}
                </div>
              )}
              <div className="flex">
                {modal === 'edit' ? (
                  <button className="danger" onClick={() => dialog('delete')}>
                    <Trash2 />
                    Xóa
                  </button>
                ) : (
                  <small>Soạn các bài tiếp theo khi mở.</small>
                )}
                <button className="primary" disabled={loading} onClick={submit}>
                  {modal === 'edit' ? 'Lưu thay đổi' : 'Tạo bài giảng'}
                </button>
              </div>
            </>
          )}
          {(modal === 'project' || modal === 'rename') && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                projectAction()
              }}
            >
              <label>
                Tên dự án
                <input
                  autoFocus
                  maxLength={80}
                  placeholder="Ví dụ: Học kỳ 1"
                  value={newName}
                  onChange={(e) => changeName(e.target.value)}
                />
              </label>
              <button disabled={loading} className="primary">
                {modal === 'project' ? 'Tạo dự án' : 'Lưu tên'}
              </button>
            </form>
          )}
          {modal === 'removeProject' && (
            <>
              <p>
                Giữ lại toàn bộ bài giảng trong “{project}” và chuyển sang mục
                chưa phân loại.
              </p>
              <button
                disabled={loading}
                className="danger"
                onClick={projectAction}
              >
                Xóa dự án
              </button>
            </>
          )}
          {modal === 'delete' && draft && (
            <>
              <p>
                “{draft.title}” cùng lịch sử học sẽ bị xóa. Tài liệu nguồn vẫn
                nằm trong thư viện.
              </p>
              <button
                className="danger"
                disabled={loading}
                onClick={() =>
                  run('Đang xóa…', async () => {
                    await api({ remove: draft.id, revision: draft.revision })
                    set({
                      ...state,
                      courses: courses.filter((c) => c.id !== draft.id),
                    })
                    dialog('')
                  })
                }
              >
                Xóa bài giảng
              </button>
            </>
          )}
          {modal === 'files' && (
            <>
              {uploadArea}
              <p>
                Chọn một hoặc nhiều tài liệu có văn bản. Với bản quét, hãy nhận
                dạng chữ trước khi tải lên.
              </p>
            </>
          )}
          {modal === 'doc' && doc && (
            <>
              <div className="flex">
                <button
                  className="secondary"
                  disabled={pg <= 1}
                  onClick={() => page(pg - 1)}
                >
                  Trang trước
                </button>
                <small>
                  {pg} / {doc.pages}
                </small>
                <button
                  className="secondary"
                  disabled={pg >= doc.pages}
                  onClick={() => page(pg + 1)}
                >
                  Trang sau
                </button>
              </div>
              <div className="docPreview">
                {preview || 'Trang này không có văn bản.'}
              </div>
              <button className="primary" onClick={() => create(doc.id)}>
                Tạo bài từ tài liệu
              </button>
            </>
          )}
          {modal === 'removeDoc' && doc && (
            <>
              <p>{doc.name}</p>
              <button
                className="danger"
                disabled={loading}
                onClick={() =>
                  run('Đang xóa…', async () => {
                    const r = await fetch('/api/files?id=' + doc.id, {
                      method: 'DELETE',
                    })
                    if (!r.ok)
                      throw Error(((await r.json()) as { error: string }).error)
                    set({ ...state, docs: docs.filter((d) => d.id !== doc.id) })
                    dialog('')
                  })
                }
              >
                Xóa tài liệu
              </button>
            </>
          )}
          {busy && (
            <div role="status" className="working">
              <LoaderCircle className="spin" />
              {busy}
            </div>
          )}
          {error && modal !== 'new' && modal !== 'edit' && (
            <div className="err" role="alert">
              {error}
            </div>
          )}
        </ModalBox>
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </>
  )
}
