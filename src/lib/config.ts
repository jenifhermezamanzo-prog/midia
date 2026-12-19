// Variables públicas: deben leerse con nombre literal para que Next.js las incluya en el navegador.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';
export const GOOGLE_AUTH = process.env.NEXT_PUBLIC_GOOGLE_AUTH === 'true';

/** Sin Supabase configurado, la app funciona en modo demostración (datos en este dispositivo). */
export const IS_CLOUD = Boolean(SUPABASE_URL && SUPABASE_KEY);
