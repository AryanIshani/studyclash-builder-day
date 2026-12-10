import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabase = url && key?.startsWith('sb_publishable_') &&
  key !== 'sb_publishable_replace_me' ? createClient(url, key) : null

export interface Result {
  correct_choice: number
  explanation: string
  host_choice: number
  guest_choice: number
  host_score: number
  guest_score: number
}

export interface Room {
  id: string
  host_id: string
  host_name: string
  guest_id: string | null
  guest_name: string | null
  host_ready: boolean
  guest_ready: boolean
  result: Result | null
  version: number
}

export interface Invitation {
  room: Room
  code?: string
}
