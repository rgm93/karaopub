import { createClient } from '@supabase/supabase-js'
const sb = createClient(process.env.SU, process.env.SA)
const { error } = await sb.auth.signInWithPassword({ email: process.env.E, password: process.env.P })
if (error) { console.error('login fail', error.message); process.exit(1) }
const settings = { p_max_songs_per_singer: 5, p_interlude_seconds: 40, p_queue_mode: 'fifo', p_max_queue: 100, p_voting_enabled: false }
let n = 0
const iv = setInterval(async () => {
  const { error: e } = await sb.rpc('karaoke_update_settings', settings)
  if (e) console.error('rpc', e.message)
  if (++n % 10 === 0) console.log('noise x' + n)
}, 700)
setTimeout(() => { clearInterval(iv); console.log('done'); process.exit(0) }, 180000)
