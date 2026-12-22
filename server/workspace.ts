import { env } from 'cloudflare:workers'
import { type Course, type Prefs, defaultPrompt } from '@/lib/types'
import { demoCourses, demoDocs } from '@/lib/seed'
import { z } from 'zod'
const initial = {
  projects: ['Deep Learning', 'Ôn thi cuối kỳ'],
  prompt: defaultPrompt,
}
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/)
const title = z.string().trim().min(1).max(180)
const revision = z.number().int().min(-1)
const quiz = z.object({
  question: z.string(),
  options: z.array(z.string()).length(4),
  correct: z.number().int().min(0).max(3),
  hint: z.string(),
  feedback: z.array(z.string()).length(4),
})
const slide = z.object({
  example: z.string(),
  concept: z.string(),
  worked: z.string(),
  tip: z.string(),
  quiz,
  refs: z.array(z.object({ id, page: z.number().int().positive() })),
})
const lesson = z.object({
  title: z.string(),
  goal: z.string(),
  slide: slide.optional(),
  variants: z.array(quiz),
  attempts: z.array(
    z.object({
      q: z.number(),
      answer: z.number(),
      ok: z.boolean(),
      at: z.number(),
    }),
  ),
  chat: z.array(
    z.object({ role: z.enum(['user', 'assistant']), text: z.string() }),
  ),
})
const courseSchema = z
  .object({
    id,
    title,
    project: z.string().max(180),
    tags: z.array(title).max(24),
    favorite: z.boolean(),
    sources: z.array(id).max(12),
    prompt: z.string().max(6000),
    cover: z.number().int().min(0).max(5),
    current: z.number().int().min(0),
    lessons: z.array(lesson).min(1).max(40),
    revision,
    updated: z.number(),
  })
  .refine((c) => c.current < c.lessons.length)
const conflict = () =>
  Response.json(
    {
      error:
        'Dữ liệu đã thay đổi ở cửa sổ khác. Hãy tải lại trang trước khi sửa tiếp.',
    },
    { status: 409 },
  )
export async function loadPrefs(user: string): Promise<Prefs> {
  const row = await env.DB.prepare(
    'SELECT prefs,revision FROM profiles WHERE owner=?',
  )
    .bind(user)
    .first<{ prefs: string; revision: number }>()
  return row
    ? { ...JSON.parse(row.prefs), revision: row.revision }
    : { ...initial, revision: 0 }
}
export class Workspace {
  constructor(readonly user: string) {}
  async init() {
    const db = env.DB,
      u = this.user
    if (
      !(await db
        .prepare('SELECT 1 FROM profiles WHERE owner=?')
        .bind(u)
        .first())
    ) {
      await db.batch([
        db
          .prepare('INSERT OR IGNORE INTO profiles (owner,prefs) VALUES (?,?)')
          .bind(u, JSON.stringify(initial)),
        ...demoCourses.map((c) =>
          db
            .prepare(
              'INSERT OR IGNORE INTO courses (owner,id,data) VALUES (?,?,?)',
            )
            .bind(u, c.id, JSON.stringify(c)),
        ),
      ])
    }
    const [prefs, courses, docs] = await Promise.all([
      loadPrefs(u),
      db
        .prepare('SELECT data,revision FROM courses WHERE owner=?')
        .bind(u)
        .all<{ data: string; revision: number }>(),
      db
        .prepare(
          'SELECT id,name,pages,size,created FROM documents WHERE owner=? ORDER BY created DESC',
        )
        .bind(u)
        .all(),
    ])
    return {
      prefs,
      courses: courses.results.map((row) => ({
        ...JSON.parse(row.data),
        revision: row.revision,
      })),
      docs: [...docs.results, ...demoDocs],
    }
  }
  async change(body: any) {
    const db = env.DB,
      u = this.user
    if (body.prefs) {
      const { revision: r, ...p } = z
        .object({
          revision,
          projects: z.array(title).max(200),
          prompt: z.string().max(6000),
        })
        .parse(body.prefs)
      const result = await db
        .prepare(
          'UPDATE profiles SET prefs=?,revision=revision+1 WHERE owner=? AND revision=?',
        )
        .bind(JSON.stringify(p), u, r)
        .run()
      return result.meta.changes
        ? Response.json({ ...p, revision: r + 1 })
        : conflict()
    }
    if (body.remove) {
      const result = await db
        .prepare('DELETE FROM courses WHERE owner=? AND id=? AND revision=?')
        .bind(u, id.parse(body.remove), revision.parse(body.revision))
        .run()
      return result.meta.changes ? Response.json({ ok: true }) : conflict()
    }
    const c: Course = courseSchema.parse(body.course)
    const data = JSON.stringify(c)
    if (new TextEncoder().encode(data).length > 1600000)
      return Response.json(
        {
          error:
            'Bài giảng đã đạt giới hạn dung lượng. Hãy tạo phần tiếp theo.',
        },
        { status: 413 },
      )
    const result =
      c.revision === -1
        ? await db
            .prepare(
              'INSERT OR IGNORE INTO courses(owner,id,data) VALUES(?,?,?)',
            )
            .bind(u, c.id, data)
            .run()
        : await db
            .prepare(
              'UPDATE courses SET data=?,revision=revision+1 WHERE owner=? AND id=? AND revision=?',
            )
            .bind(data, u, c.id, c.revision)
            .run()
    return result.meta.changes
      ? Response.json({ ...c, revision: c.revision + 1 })
      : conflict()
  }
}
