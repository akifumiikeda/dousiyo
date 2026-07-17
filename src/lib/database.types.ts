/**
 * Supabase データベース型定義
 *
 * supabase gen types typescript で自動生成する代わりに
 * スキーマに合わせて手動管理する。
 * スキーマを変更したらここも必ず更新すること。
 *
 * @supabase/postgrest-js の GenericTable が
 * Relationships フィールドを要求するため含めている。
 */

type PatientStatus = 'pending' | 'doctor_asked' | 'waiting_docs' | 'completed'
type TreatmentType = 'massage' | 'manual_therapy'

export type Database = {
  public: {
    Tables: {
      patients: {
        Row: {
          id: string
          name: string
          doctor_name: string
          memo: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          doctor_name: string
          memo?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          doctor_name?: string
          memo?: string
          updated_at?: string
        }
        Relationships: []
      }
      consents: {
        Row: {
          id: string
          patient_id: string
          treatment_type: TreatmentType
          consent_date: string   // DATE → YYYY-MM-DD
          expiry_date: string    // DATE → YYYY-MM-DD
          status: PatientStatus
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          patient_id: string
          treatment_type: TreatmentType
          consent_date: string
          expiry_date: string
          status?: PatientStatus
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          patient_id?: string
          treatment_type?: TreatmentType
          consent_date?: string
          expiry_date?: string
          status?: PatientStatus
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'consents_patient_fk'
            columns: ['patient_id']
            isOneToOne: false
            referencedRelation: 'patients'
            referencedColumns: ['id']
          },
        ]
      }
      consent_histories: {
        Row: {
          id: string
          patient_id: string
          treatment_type: TreatmentType
          consent_date: string
          expiry_date: string
          created_at: string
        }
        Insert: {
          id?: string
          patient_id: string
          treatment_type: TreatmentType
          consent_date: string
          expiry_date: string
          created_at?: string
        }
        Update: {
          id?: string
          patient_id?: string
          treatment_type?: TreatmentType
          consent_date?: string
          expiry_date?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'consent_histories_patient_fk'
            columns: ['patient_id']
            isOneToOne: false
            referencedRelation: 'patients'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
  }
}

// テーブルの型をエクスポート（storage.ts での利用用）
export type PatientRow    = Database['public']['Tables']['patients']['Row']
export type PatientInsert = Database['public']['Tables']['patients']['Insert']
export type PatientUpdate = Database['public']['Tables']['patients']['Update']
export type ConsentRow    = Database['public']['Tables']['consents']['Row']
export type ConsentInsert = Database['public']['Tables']['consents']['Insert']
export type ConsentUpdate = Database['public']['Tables']['consents']['Update']
export type ConsentHistoryInsert = Database['public']['Tables']['consent_histories']['Insert']
