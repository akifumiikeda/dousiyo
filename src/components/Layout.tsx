import { ReactNode } from 'react'
import { BottomNav } from './BottomNav'

interface Props {
  title: string
  children: ReactNode
  headerRight?: ReactNode
}

export function Layout({ title, children, headerRight }: Props) {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-40 bg-blue-700 text-white shadow">
        <div className="flex items-center justify-between px-4 h-12 max-w-lg mx-auto">
          <h1 className="text-base font-bold truncate">{title}</h1>
          {headerRight && <div className="shrink-0 ml-2">{headerRight}</div>}
        </div>
      </header>
      <main className="max-w-lg mx-auto px-4 py-4 pb-24">
        {children}
      </main>
      <BottomNav />
    </div>
  )
}
