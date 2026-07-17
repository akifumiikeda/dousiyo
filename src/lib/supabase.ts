import { createClient, SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/**
 * Supabase クライアント。
 * 環境変数が未設定の場合は null。
 * null のときは storage.ts が localStorage にフォールバックする。
 */
export const supabase: SupabaseClient<Database> | null =
  url && key
    ? createClient<Database>(url, key, {
        auth: {
          // 認証なし運用のため自動リフレッシュ・セッション永続化は不要
          autoRefreshToken: false,
          persistSession: false,
        },
        db: {
          schema: 'public',
        },
      })
    : null
