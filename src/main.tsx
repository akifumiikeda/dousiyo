import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { initializeDummyData } from './data/dummyData'
import { migrateLocalStorageIfNeeded } from './lib/migration'
import { supabase } from './lib/supabase'

// localStorage 運用時のみ: 初回ダミー投入 → v1→v2 移行（冪等・非破壊）
if (!supabase) {
  initializeDummyData()
  const result = migrateLocalStorageIfNeeded()
  if (result.migrated) {
    // 移行が走ったことを記録（検証は verifyLocalMigration() で確認可能）
    console.info('[migration] localStorage v1→v2 完了', result)
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
