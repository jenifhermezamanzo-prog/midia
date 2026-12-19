'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Mail } from 'lucide-react';
import { Brand, BrandMark, TAGLINE } from '@/components/Brand';
import { GOOGLE_AUTH, IS_CLOUD } from '@/lib/config';
import { supabaseBrowser } from '@/lib/supabase/client';

type Mode = 'signin' | 'signup' | 'magic';

const ERRORS: [RegExp, string][] = [
  [/invalid login credentials/i, 'Correo o contraseña incorrectos.'],
  [/already registered|already been registered/i, 'Ya existe una cuenta con ese correo. Inicia sesión.'],
  [/password should be at least/i, 'La contraseña debe tener al menos 8 caracteres.'],
  [/email not confirmed/i, 'Confirma tu correo: te enviamos un enlace al registrarte.'],
  [/rate limit|too many/i, 'Demasiados intentos. Espera un momento y vuelve a intentarlo.'],
  [/invalid email|unable to validate email/i, 'Ese correo no parece válido.'],
];
const translate = (m: string) => ERRORS.find(([re]) => re.test(m))?.[1] ?? 'Algo salió mal. Inténtalo de nuevo.';

export default function LoginPage() {
  return (
    <div className="auth">
      <aside className="auth-art">
        <span className="brand" style={{ color: '#f4efe6' }}>
          <BrandMark className="brand-mark on-dark" />
          <span className="brand-name">mi d<em>í</em>a</span>
        </span>
        <h1>
          Tu vida tiene muchas cosas <em>importantes</em>.
        </h1>
        <div>
          <p style={{ fontSize: '1.1rem', maxWidth: '34ch', opacity: 0.9, margin: 0 }}>Nosotros te ayudamos a organizarlas: anota como hablas, recibe avisos a tiempo y reorganiza tu día sin culpa.</p>
          <svg viewBox="0 0 400 120" style={{ width: '100%', maxWidth: 440, marginTop: 36, opacity: 0.9 }} aria-hidden>
            <path d="M120 92a80 80 0 0 1 160 0z" fill="#EE9B72" />
            <path d="M200 6v16M118 34l11 11M282 34l-11 11" stroke="#F6D2BE" strokeWidth="7" strokeLinecap="round" />
            <path d="M20 94h360" stroke="#F5F2EC" strokeWidth="7" strokeLinecap="round" />
            <path d="M90 110h220" stroke="#F5F2EC" strokeWidth="6" strokeLinecap="round" opacity=".4" />
          </svg>
        </div>
      </aside>
      <div className="auth-form">
        <Suspense>
          <Form />
        </Suspense>
      </div>
    </div>
  );
}

function Form() {
  const params = useSearchParams();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(params.get('error') ? 'El enlace expiró o ya se usó. Pide uno nuevo.' : '');
  const [sent, setSent] = useState('');

  if (!IS_CLOUD) {
    return (
      <div>
        <div className="hide-desktop" style={{ marginBottom: 28 }}><Brand /></div>
        <h2 className="display" style={{ fontSize: '2rem' }}>Modo demostración</h2>
        <p className="muted">Supabase aún no está configurado, así que no hay cuentas: tus datos se guardan solo en este dispositivo.</p>
        <Link className="btn btn-primary btn-block" href="/">Entrar a la demostración</Link>
        <p className="tiny muted" style={{ marginTop: 18 }}>Para activar cuentas, agrega las variables de Supabase (ver README).</p>
      </div>
    );
  }

  const redirect = () => `${window.location.origin}/auth/callback`;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const sb = supabaseBrowser();
    try {
      if (mode === 'signin') {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        window.location.href = '/';
        return;
      }
      if (mode === 'signup') {
        if (password.length < 8) throw new Error('Password should be at least 8 characters');
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect(), data: { name: name.trim() } } });
        if (error) throw error;
        if (data.session) {
          window.location.href = '/';
          return;
        }
        setSent('Te enviamos un correo para confirmar tu cuenta. Ábrelo desde este dispositivo.');
      }
      if (mode === 'magic') {
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect() } });
        if (error) throw error;
        setSent('Te enviamos un enlace para entrar. Revisa tu correo (y la carpeta de spam).');
      }
    } catch (err) {
      setError(translate(err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    await supabaseBrowser().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirect() } });
  }

  if (sent) {
    return (
      <div style={{ textAlign: 'center' }}>
        <Mail size={44} style={{ color: 'var(--primary)' }} />
        <h2 className="h2" style={{ marginTop: 12 }}>Revisa tu correo</h2>
        <p className="muted">{sent}</p>
        <button className="link-btn" onClick={() => setSent('')}>Volver</button>
      </div>
    );
  }

  return (
    <div>
      <div className="hide-desktop" style={{ marginBottom: 28 }}><Brand /></div>
      <h2 className="display" style={{ fontSize: '2rem' }}>{mode === 'signup' ? 'Crea tu cuenta' : 'Hola de nuevo'}</h2>
      <p className="muted" style={{ marginTop: 6 }}>{mode === 'signup' ? 'Gratis y en menos de un minuto.' : 'Entra para ver tu día.'}</p>

      {GOOGLE_AUTH && (
        <>
          <button className="btn btn-ghost btn-block" onClick={google} style={{ marginTop: 18 }}>
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.5 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.8 6C12.3 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4 7.1-10 7.1-17.5z"/><path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.3.8-4.7l-7.8-6C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.8-6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.7-4.1-13.6-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z"/></svg>
            Continuar con Google
          </button>
          <div className="divider">o con tu correo</div>
        </>
      )}

      <form onSubmit={submit} className="stack" style={{ marginTop: GOOGLE_AUTH ? 0 : 22, gap: 14 }}>
        {mode === 'signup' && (
          <div className="field">
            <label className="label" htmlFor="l-name">Nombre</label>
            <input id="l-name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" maxLength={60} />
          </div>
        )}
        <div className="field">
          <label className="label" htmlFor="l-email">Correo</label>
          <input id="l-email" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
        </div>
        {mode !== 'magic' && (
          <div className="field">
            <label className="label" htmlFor="l-pass">Contraseña</label>
            <input id="l-pass" className="input" type="password" required minLength={mode === 'signup' ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
            {mode === 'signup' && <span className="tiny muted">Mínimo 8 caracteres.</span>}
          </div>
        )}
        {error && <div className="banner warn" role="alert">{error}</div>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? <span className="spinner" style={{ width: 18, height: 18, borderTopColor: 'currentColor' }} /> : mode === 'signin' ? 'Entrar' : mode === 'signup' ? 'Crear cuenta' : 'Enviarme un enlace'}
        </button>
      </form>

      <div className="stack small" style={{ marginTop: 20, gap: 6, textAlign: 'center' }}>
        {mode !== 'magic' && <button className="link-btn" onClick={() => { setMode('magic'); setError(''); }}>Entrar sin contraseña (enlace por correo)</button>}
        {mode !== 'signup' ? (
          <span className="muted">¿Primera vez? <button className="link-btn" onClick={() => { setMode('signup'); setError(''); }}>Crea tu cuenta</button></span>
        ) : (
          <span className="muted">¿Ya tienes cuenta? <button className="link-btn" onClick={() => { setMode('signin'); setError(''); }}>Inicia sesión</button></span>
        )}
      </div>
      <p className="tiny muted" style={{ marginTop: 28, textAlign: 'center' }}>{TAGLINE}</p>
    </div>
  );
}
