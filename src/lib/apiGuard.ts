import 'server-only';
import { NextResponse } from 'next/server';
import { IS_CLOUD } from './config';
import { aiConfig } from './ai';
import { supabaseServer } from './supabase/server';

/**
 * Decide si una petición puede usar la IA.
 *  · Con Supabase: exige sesión y aplica el límite diario por persona (AI_DAILY_LIMIT).
 *  · Modo demostración: la IA solo se usa si DEMO_AI=true (evita gastos de terceros en un despliegue abierto).
 */
export async function guardAI(): Promise<{ allowed: true } | { allowed: false; reason: 'off' | 'limit'; response?: NextResponse }> {
  if (!aiConfig()) return { allowed: false, reason: 'off' };
  if (!IS_CLOUD) {
    return process.env.DEMO_AI === 'true' || process.env.NODE_ENV !== 'production'
      ? { allowed: true }
      : { allowed: false, reason: 'off' };
  }
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) return { allowed: false, reason: 'off', response: NextResponse.json({ error: 'unauthorized' }, { status: 401 }) };
  const limit = Number(process.env.AI_DAILY_LIMIT ?? 60);
  const { data: count, error } = await sb.rpc('bump_ai_usage');
  if (error) return { allowed: true }; // si el contador falla, no bloquear a la persona
  if (typeof count === 'number' && count > limit) return { allowed: false, reason: 'limit' };
  return { allowed: true };
}
