import './globals.css'
export const metadata = {
  title: 'Luma · Góc học tập',
  description: 'Học theo từng chủ đề, ôn tập bằng câu hỏi và lưu lại tiến độ.',
  icons: { icon: '/favicon.svg' },
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  )
}
