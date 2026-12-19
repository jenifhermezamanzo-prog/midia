import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { pushReady, sendPush } from '@/lib/push';
import { IS_CLOUD } from '@/lib/config';

export const dynamic = 'force-dynamic';

export async function POST() {
  if (!IS_CLOUD || !pushReady()) return NextResponse.json({ error: 'push_off' }, { status: 400 });
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { data: subs } = await sb.from('push_subscriptions').select('id, endpoint, p256dh, auth');
  if (!subs?.length) return NextResponse.json({ error: 'no_subscription' }, { status: 400 });
  const r = await sendPush(subs, { title: 'Mi Día 🔔', body: '¡Listo! Así te llegarán los avisos.', url: '/', tag: 'test' });
  if (r.gone.length) await sb.from('push_subscriptions').delete().in('id', r.gone);
  return NextResponse.json({ sent: r.sent });
}
