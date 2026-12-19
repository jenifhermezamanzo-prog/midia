import 'server-only';
import * as webpush from 'web-push';

let configured = false;
export function pushReady(): boolean {
  if (configured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:avisos@midia.app', pub, priv);
  configured = true;
  return true;
}

export interface SubRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Envía a todas las suscripciones; devuelve los id de las que ya no existen (para borrarlas). */
export async function sendPush(subs: SubRow[], payload: { title: string; body: string; url?: string; tag?: string }) {
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 60, urgency: 'high' },
        );
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) gone.push(s.id);
        else console.error('push', code, (e as Error).message);
      }
    }),
  );
  return { sent, gone };
}
