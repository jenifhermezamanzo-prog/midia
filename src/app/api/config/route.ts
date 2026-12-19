import { NextResponse } from 'next/server';
import { aiConfig } from '@/lib/ai';
import { IS_CLOUD } from '@/lib/config';

export const dynamic = 'force-dynamic';

export function GET() {
  const ai = aiConfig();
  const aiOn = !!ai && (IS_CLOUD || process.env.DEMO_AI === 'true' || process.env.NODE_ENV !== 'production');
  return NextResponse.json({
    cloud: IS_CLOUD,
    ai: aiOn ? ai!.provider : null,
    push: Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && IS_CLOUD),
  });
}
