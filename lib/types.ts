export type Quiz = {
  question: string
  options: string[]
  correct: number
  hint: string
  feedback: string[]
}
export type Ref = { id: string; page: number }
export type Slide = {
  example: string
  concept: string
  worked: string
  tip: string
  quiz: Quiz
  refs: Ref[]
}
export type Lesson = {
  title: string
  goal: string
  slide?: Slide
  variants: Quiz[]
  attempts: { q: number; answer: number; ok: boolean; at: number }[]
  chat: { role: 'user' | 'assistant'; text: string }[]
}
export type Course = {
  id: string
  title: string
  project: string
  tags: string[]
  favorite: boolean
  sources: string[]
  prompt: string
  cover: number
  current: number
  lessons: Lesson[]
  updated: number
  revision: number
}
export type Doc = {
  id: string
  name: string
  pages: number
  size: number
  created: number
}
export type Prefs = { projects: string[]; prompt: string; revision: number }
export type State = {
  name: string
  email: string
  courses: Course[]
  docs: Doc[]
  prefs: Prefs
}
export const passed = (l: Lesson) => l.attempts.some((a) => a.ok)
export const completed = (c: Course) => c.lessons.filter(passed).length
export const percent = (c: Course) =>
  Math.round((completed(c) * 100) / c.lessons.length)
export const defaultPrompt =
  'Dạy từ cơ bản bằng tiếng Việt. Bắt đầu bằng ví dụ thực tế, giải thích khái niệm, làm mẫu từng bước, nêu mẹo nhớ và bẫy dễ nhầm. Bám sát đề cương và dạng đề đã cung cấp.'
