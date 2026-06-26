import { createClient } from '@supabase/supabase-js'

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ?? 'https://sbzfpetppacxlchldfkb.supabase.co'
const supabaseKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ?? 'sb_publishable_QMEY1ftEqgwzIvZbyiGltg_TEC1MGGL'

export const supabase = createClient(supabaseUrl, supabaseKey)
