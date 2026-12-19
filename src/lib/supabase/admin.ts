import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL } from '../config';

/** Cliente con privilegios de servicio. Solo para tareas del servidor (cron de recordatorios). */
export function supabaseAdmin() {
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!SUPABASE_URL || !key) throw new Error('Falta SUPABASE_SECRET_KEY');
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
