'use client'

import { useState, useEffect, useRef, Fragment, type ReactNode } from 'react'
import {
  BookOpen,
  BookOpenCheck,
  Bot,
  Check,
  CircleCheck,
  CircleHelp,
  CircleX,
  FileText,
  GraduationCap,
  Lightbulb,
  List,
  LoaderCircle,
  MessageCircle,
  PanelLeft,
  RefreshCcw,
  Send,
  X,
} from 'lucide-react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import './reader.css'
import {
  completed,
  passed,
  percent,
  type Course,
  type Doc,
  type Lesson,
  type Quiz,
  type Ref,
  type Slide,
} from '@/lib/types'
import { askAI } from '@/lib/ai-client'

type Props = {
  course: Course
  docs: Doc[]
  save: (c: Course) => Promise<void>
  onBack: () => void
  onAI: () => void
  notify: (s: string) => void
}

// Keep uploaded/AI text as React text nodes. Only KaTeX may emit HTML.
function Inline({ text }: { text: string }) {
  return text
    .split(
      /(```[\s\S]*?```|`[^`\n]+`|\*\*[^\n]+?\*\*|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])/g,
    )
    .map((v, i) => {
      if (i % 2 === 0) return <Fragment key={i}>{v}</Fragment>
      if (v.startsWith('```'))
        return (
          <code key={i} className="lr-code">
            {v.slice(3, -3).replace(/^\w*\n/, '')}
          </code>
        )
      if (v.startsWith('`')) return <code key={i}>{v.slice(1, -1)}</code>
      if (v.startsWith('**')) return <strong key={i}>{v.slice(2, -2)}</strong>
      const display = v.startsWith('$$') || v.startsWith('\\[')
      const d = v.startsWith('$') && !display ? 1 : 2
      try {
        const __html = katex.renderToString(v.slice(d, -d), {
          displayMode: display,
          trust: false,
          maxExpand: 200,
          maxSize: 10,
          throwOnError: true,
          strict: 'ignore',
        })
        return (
          <span
            key={i}
            className={display ? 'lr-math' : ''}
            dangerouslySetInnerHTML={{ __html }}
          />
        )
      } catch {
        return <Fragment key={i}>{v}</Fragment>
      }
    })
}

function Panel({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="lr-dialog">
        <div className="lr-head">
          <strong>{title}</strong>
          <button className="lr-icon" aria-label="Đóng" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

function KnowledgeCheck({
  lesson,
  busy,
  submit,
  variant,
  ask,
}: {
  lesson: Lesson
  busy: boolean
  submit: (q: number, a: number) => Promise<boolean>
  variant: () => void
  ask: () => void
}) {
  const [hint, setHint] = useState(false)
  const [retrying, retry] = useState(false)
  const [pending, setPending] = useState(-1)
  const q = lesson.variants.length
  const quiz = q ? lesson.variants[q - 1] : lesson.slide!.quiz
  const attempts = lesson.attempts.filter((a) => a.q === q)
  const choice = retrying ? undefined : attempts.at(-1)
  const active = choice?.answer ?? pending
  async function answer(a: number) {
    if (busy || choice || pending >= 0) return
    setPending(a)
    if (await submit(q, a)) retry(false)
    setPending(-1)
  }
  return (
    <section className="lr-test" aria-labelledby="lr-quiz">
      <div className="lr-row">
        <h2 id="lr-quiz">
          <CircleHelp />
          Kiểm tra nhanh
        </h2>
        <small>{q ? 'Biến thể ' + q : 'Chọn một đáp án'}</small>
      </div>
      <div className="lr-question">
        <Inline text={quiz.question} />
      </div>
      <div className="lr-options">
        {quiz.options.map((o, i) => {
          const correct = !!choice && i === quiz.correct
          const wrong = choice && choice.answer === i && !choice.ok
          return (
            <button
              key={i}
              className={
                correct
                  ? 'lr-right'
                  : wrong
                    ? 'lr-wrong'
                    : active === i
                      ? 'lr-pending'
                      : ''
              }
              disabled={!!choice || busy}
              onClick={() => answer(i)}
            >
              <span>{String.fromCharCode(65 + i)}</span>
              <div>
                <Inline text={o} />
              </div>
              {correct ? (
                <CircleCheck aria-label="Đáp án đúng" />
              ) : wrong ? (
                <CircleX aria-label="Bạn chọn sai" />
              ) : active === i ? (
                <LoaderCircle className="lr-spin" />
              ) : null}
            </button>
          )
        })}
      </div>
      {!choice ? (
        <>
          <button
            className="lr-link"
            onClick={() => setHint(!hint)}
            aria-expanded={hint}
          >
            <Lightbulb />
            {hint ? 'Ẩn gợi ý' : 'Xem gợi ý'}
          </button>
          {hint && (
            <p>
              <Inline text={quiz.hint} />
            </p>
          )}
        </>
      ) : (
        <div aria-live="polite">
          <div className={'lr-result ' + (choice.ok ? 'lr-ok' : '')}>
            <strong>{choice.ok ? 'Chính xác!' : 'Chưa chính xác'}</strong>
            <p>
              <Inline text={quiz.feedback[choice.answer]} />
            </p>
            {!choice.ok && (
              <p>
                <b>Đáp án {String.fromCharCode(65 + quiz.correct)}. </b>
                <Inline text={quiz.feedback[quiz.correct]} />
              </p>
            )}
          </div>
          <details>
            <summary>Giải thích các lựa chọn</summary>
            {quiz.feedback.map((s, i) => (
              <p key={i}>
                <b>{String.fromCharCode(65 + i)}. </b>
                <Inline text={s} />
              </p>
            ))}
          </details>
          <div className="lr-actions">
            <button
              className="lr-border"
              disabled={busy}
              onClick={() => {
                retry(true)
                setHint(false)
              }}
            >
              <RefreshCcw />
              Làm lại
            </button>
            <button className="lr-border" disabled={busy} onClick={variant}>
              <BookOpenCheck />
              Câu tương tự
            </button>
            {!choice.ok && (
              <button className="lr-link" disabled={busy} onClick={ask}>
                Hỏi gia sư
              </button>
            )}
          </div>
        </div>
      )}
      {lesson.attempts.length > 0 && (
        <details className="lr-history">
          <summary>Lịch sử trả lời ({lesson.attempts.length})</summary>
          {[...lesson.attempts].reverse().map((a, i) => {
            const item = a.q ? lesson.variants[a.q - 1] : lesson.slide!.quiz
            return (
              <p key={i}>
                <b>
                  {a.ok ? 'Đúng' : 'Sai'} ·{' '}
                  {new Date(a.at).toLocaleString('vi-VN')}
                </b>
                <br />
                <Inline text={item.question} />
                <br />
                Bạn chọn {String.fromCharCode(65 + a.answer)}.{' '}
                <Inline text={item.options[a.answer]} />
              </p>
            )
          })}
        </details>
      )}
    </section>
  )
}

export default function Reader({
  course: c,
  docs,
  save,
  onBack,
  onAI,
  notify,
}: Props) {
  const [modal, setModal] = useState<'chat' | 'list' | 'ref' | null>(null)
  const [busy, setBusy] = useState('')
  const [issue, setIssue] = useState('')
  const [draft, setDraft] = useState('')
  const [source, setSource] = useState({ title: '', text: '' })
  const scroll = useRef<HTMLDivElement>(null)
  const messages = useRef<HTMLDivElement>(null)
  const question = useRef<HTMLTextAreaElement>(null)
  const lock = useRef(false)
  const sourceSeq = useRef(0)
  const current = c.current
  const lesson = c.lessons[current]
  const s = lesson.slide
  const done = completed(c)
  const label = (ref: Ref) =>
    (docs.find((d) => d.id === ref.id)?.name || ref.id) + ' · tr. ' + ref.page
  useEffect(() => {
    if (modal === 'chat')
      messages.current?.scrollTo(0, messages.current.scrollHeight)
  }, [modal, lesson.chat.length, busy])
  useEffect(() => {
    scroll.current?.scrollTo(0, 0)
    setDraft('')
  }, [current])

  async function run(status: string, action: () => Promise<void>) {
    if (lock.current) return false
    lock.current = true
    setBusy(status)
    setIssue('')
    try {
      await action()
      return true
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Thao tác chưa thành công. Vui lòng thử lại.'
      if (status.startsWith('Đang lưu')) notify(msg)
      else setIssue(msg)
      return false
    } finally {
      setBusy('')
      lock.current = false
    }
  }
  const update = (changes: Partial<Lesson>, index = current) =>
    save({
      ...c,
      current: index,
      updated: Date.now(),
      lessons: c.lessons.map((l, i) =>
        i === index ? { ...l, ...changes } : l,
      ),
    })

  function go(index: number) {
    if (busy) return
    setModal(null)
    const item = c.lessons[index]
    if (item.slide) {
      if (index !== current)
        void run('Đang lưu tiến độ…', () => update({}, index))
      return
    }
    void run(
      'Đang soạn bài ' + (index + 1) + ' theo tiến độ của bạn…',
      async () => {
        const slide: Slide = await askAI('slide', c, index)
        await update({ slide }, index)
      },
    )
  }
  const submit = (q: number, answer: number) =>
    run('Đang lưu câu trả lời…', () => {
      const quiz = q ? lesson.variants[q - 1] : s!.quiz
      const attempt = { q, answer, at: Date.now(), ok: answer === quiz.correct }
      return update({ attempts: [...lesson.attempts, attempt] })
    })
  function variant() {
    void run('Đang tạo câu hỏi tương tự…', async () => {
      const quiz: Quiz = await askAI('variant', c, current)
      await update({ variants: [...lesson.variants, quiz] })
      requestAnimationFrame(() =>
        document.getElementById('lr-quiz')?.scrollIntoView({ block: 'center' }),
      )
    })
  }
  function openChat(prompt = draft) {
    setDraft(prompt)
    setModal('chat')
    requestAnimationFrame(() => question.current?.focus())
  }
  function chat() {
    const text = draft.trim()
    if (!text || busy) return
    void run('Gia sư đang trả lời…', async () => {
      const reply: string = await askAI('chat', c, current, text)
      await update({
        chat: [
          ...lesson.chat,
          { role: 'user', text },
          { role: 'assistant', text: reply },
        ],
      })
      setDraft('')
    })
  }
  async function view(ref: Ref) {
    const n = ++sourceSeq.current
    const title = label(ref)
    setModal('ref')
    setSource({ title, text: 'Đang tải nội dung…' })
    try {
      const response = await fetch(
        '/api/files?' +
          new URLSearchParams({ id: ref.id, page: String(ref.page) }),
      )
      if (!response.ok) throw new Error()
      const { text } = (await response.json()) as { text: string }
      if (n === sourceSeq.current)
        setSource({
          title,
          text: text || 'Trang này không có văn bản trích xuất.',
        })
    } catch {
      if (n === sourceSeq.current)
        setSource({
          title,
          text: 'Không tải được trang này. Kiểm tra tài liệu trong thư viện.',
        })
    }
  }
  const outline = (
    <div className="lr-outline">
      <h2>{c.title}</h2>
      <div className="lr-row">
        <small>
          Hoàn thành {done}/{c.lessons.length} bài
        </small>
        <b>{percent(c)}%</b>
      </div>
      <progress value={done} max={c.lessons.length} />
      <nav aria-label="Các bài học">
        {c.lessons.map((l, i) => (
          <button
            key={i}
            disabled={!!busy}
            aria-current={i === current ? 'step' : undefined}
            onClick={() => go(i)}
          >
            <span className={passed(l) ? 'lr-complete' : ''}>
              {passed(l) ? <Check aria-label="Hoàn thành" /> : i + 1}
            </span>
            <div>
              {l.title}
              {!l.slide && <small>Soạn khi mở bài</small>}
            </div>
          </button>
        ))}
      </nav>
    </div>
  )
  const notice = (
    <>
      {busy && (
        <div className="lr-status" role="status">
          <LoaderCircle className="lr-spin" />
          {busy}
        </div>
      )}
      {issue && (
        <div className="lr-issue" role="alert">
          <span>{issue}</span>
          <button
            className="lr-link"
            onClick={() => {
              setModal(null)
              onAI()
            }}
          >
            Kết nối AI
          </button>
          <button
            className="lr-icon"
            aria-label="Đóng thông báo"
            onClick={() => setIssue('')}
          >
            <X />
          </button>
        </div>
      )}
    </>
  )
  const next =
    current + 1 < c.lessons.length
      ? current + 1
      : c.lessons.findIndex((l) => !passed(l))
  return (
    <div className="lr">
      <header className="lr-head">
        <button
          className="lr-icon"
          onClick={onBack}
          disabled={!!busy}
          aria-label="Đóng bài giảng"
        >
          <X />
        </button>
        <button
          className="lr-mobile lr-icon"
          aria-label="Mục lục"
          onClick={() => setModal('list')}
        >
          <PanelLeft />
        </button>
        <strong>{c.title}</strong>
        <button className="lr-primary" onClick={() => openChat()}>
          <MessageCircle />
          Hỏi gia sư
        </button>
      </header>
      <div className="lr-body">
        <aside>{outline}</aside>
        <div className="lr-scroll" ref={scroll}>
          {modal !== 'chat' && notice}
          <article>
            <div className="lr-meta">
              <BookOpen /> Bài {current + 1} / {c.lessons.length}
              {passed(lesson) && (
                <span>
                  <CircleCheck /> Đã hoàn thành
                </span>
              )}
            </div>
            <h1>{lesson.title}</h1>
            <p className="lr-lead">{lesson.goal}</p>
            {!s ? (
              <button
                className="lr-primary"
                disabled={!!busy}
                onClick={() => go(current)}
              >
                <GraduationCap />
                Soạn bài này
              </button>
            ) : (
              <>
                <section className="lr-example">
                  <h2>Ví dụ thực tế</h2>
                  <p>
                    <Inline text={s.example} />
                  </p>
                </section>
                <section>
                  <h2>Khái niệm cần nhớ</h2>
                  <p>
                    <Inline text={s.concept} />
                  </p>
                </section>
                <section>
                  <h2>Từng bước áp dụng</h2>
                  <p>
                    <Inline text={s.worked} />
                  </p>
                </section>
                <section className="lr-tip">
                  <Lightbulb />
                  <p>
                    <Inline text={s.tip} />
                  </p>
                </section>
                {s.refs.length > 0 && (
                  <div className="lr-source">
                    {s.refs.map((ref, i) => (
                      <button
                        key={i}
                        className="lr-link"
                        onClick={() => view(ref)}
                      >
                        <FileText />
                        {label(ref)}
                      </button>
                    ))}
                  </div>
                )}
                <KnowledgeCheck
                  key={current + '-' + lesson.variants.length}
                  lesson={lesson}
                  busy={!!busy}
                  submit={submit}
                  variant={variant}
                  ask={() =>
                    openChat(
                      'Vì sao mình chọn sai ở câu vừa rồi? Hãy giải thích bằng một ví dụ khác.',
                    )
                  }
                />
              </>
            )}
            <footer>
              <button className="lr-border" onClick={() => setModal('list')}>
                <List />
                Mục lục
              </button>
              {next === -1 ? (
                <button
                  className="lr-primary"
                  disabled={!!busy}
                  onClick={onBack}
                >
                  Hoàn tất khóa học
                </button>
              ) : next !== current ? (
                <button
                  className="lr-primary"
                  disabled={!!busy}
                  onClick={() => go(next)}
                >
                  {next > current ? 'Bài tiếp theo' : 'Ôn bài chưa xong'}
                </button>
              ) : (
                <small>Trả lời đúng để hoàn thành</small>
              )}
            </footer>
          </article>
        </div>
      </div>
      {modal === 'list' && (
        <Panel title="Mục lục" close={() => setModal(null)}>
          {outline}
        </Panel>
      )}
      {modal === 'ref' && (
        <Panel title={source.title} close={() => setModal(null)}>
          <p className="lr-preview">{source.text}</p>
        </Panel>
      )}
      {modal === 'chat' && (
        <Panel title="Gia sư AI" close={() => setModal(null)}>
          <div className="lr-context">
            Bài {current + 1} · {lesson.title}
          </div>
          <div ref={messages} className="lr-messages">
            {!lesson.chat.length && (
              <div className="lr-empty">
                <Bot />
                <h2>Bạn muốn hỏi gì về bài này?</h2>
                {[
                  'Giải thích bằng một ví dụ đơn giản hơn.',
                  'Mình dễ nhầm ở điểm nào khi làm bài?',
                  'Cho mình một bài tập có lời giải từng bước.',
                ].map((t) => (
                  <button
                    key={t}
                    className="lr-border"
                    onClick={() => openChat(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
            {lesson.chat.map((m, i) => (
              <div key={i} className={'lr-' + m.role}>
                <b>{m.role === 'user' ? 'Bạn' : 'Gia sư AI'}</b>
                <p>
                  <Inline text={m.text} />
                </p>
              </div>
            ))}
          </div>
          {notice}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              chat()
            }}
          >
            <textarea
              ref={question}
              value={draft}
              maxLength={1500}
              disabled={!!busy}
              onChange={(e) => setDraft(e.target.value)}
              aria-label="Câu hỏi của bạn"
              placeholder="Nhập câu hỏi…"
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault()
                  chat()
                }
              }}
            />
            <button
              aria-label="Gửi câu hỏi"
              className="lr-primary"
              disabled={!!busy || !draft.trim()}
            >
              <Send />
            </button>
          </form>
        </Panel>
      )}
    </div>
  )
}
