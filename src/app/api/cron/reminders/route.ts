import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { pushReady, sendPush, type SubRow } from '@/lib/push';
import { dueActivityNotices, morningNotice, type Notice } from '@/lib/reminders';
import { addDays } from '@/lib/dates';
import type { Activity, Profile } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.get('authorization') ?? '';
  if (!secret) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function run(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!pushReady()) return NextResponse.json({ error: 'push_off' }, { status: 500 });

  const sb = supabaseAdmin();
  const now = new Date();
  const utcToday = now.toISOString().slice(0, 10);

  const { data: subs, error: subErr } = await sb.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth');
  if (subErr) return NextResponse.json({ error: subErr.message }, { status: 500 });
  const byUser = new Map<string, SubRow[]>();
  for (const s of subs ?? []) {
    if (!byUser.has(s.user_id)) byUser.set(s.user_id, []);
    byUser.get(s.user_id)!.push(s);
  }
  const userIds = [...byUser.keys()];
  let sent = 0;
  const gone: string[] = [];

  for (let i = 0; i < userIds.length; i += 200) {
    const chunk = userIds.slice(i, i + 200);
    const [{ data: profiles }, { data: acts }] = await Promise.all([
      sb.from('profiles').select('*').in('id', chunk),
      sb
        .from('activities')
        .select('*')
        .eq('status', 'pending')
        .in('user_id', chunk)
        .or(`recurrence.not.is.null,and(date.gte.${addDays(utcToday, -30)},date.lte.${addDays(utcToday, 9)})`),
    ]);

    for (const profile of (profiles ?? []) as Profile[]) {
      const mine = ((acts ?? []) as (Activity & { user_id: string })[])
        .filter((a) => a.user_id === profile.id)
        .map((a) => ({ ...a, start_time: a.start_time?.slice(0, 5) ?? null }));
      const notices: Notice[] = dueActivityNotices(mine, profile, now);
      const morning = morningNotice(mine, profile, now);
      if (morning) notices.push(morning);
      if (!notices.length) continue;

      // Registra antes de enviar: si dos ejecuciones se cruzan, solo una gana cada aviso.
      const { data: fresh, error } = await sb
        .from('notification_log')
        .upsert(notices.map((n) => ({ user_id: profile.id, key: n.key })), { onConflict: 'user_id,key', ignoreDuplicates: true })
        .select('key');
      if (error) {
        console.error('notification_log', error.message);
        continue;
      }
      const freshKeys = new Set((fresh ?? []).map((r) => r.key));
      for (const n of notices.filter((x) => freshKeys.has(x.key))) {
        const r = await sendPush(byUser.get(profile.id)!, { title: n.title, body: n.body, url: n.url, tag: n.tag });
        sent += r.sent;
        gone.push(...r.gone);
      }
    }
  }

  if (gone.length) await sb.from('push_subscriptions').delete().in('id', [...new Set(gone)]);
  return NextResponse.json({ users: userIds.length, sent, removed: gone.length });
}

export const GET = run;
export const POST = run;
