'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { CalendarDays, CloudOff, Info, ListChecks, MessageCircleHeart, Plus, Settings, Sun, Target, RefreshCw } from 'lucide-react';
import { Brand, BrandMark, TAGLINE } from './Brand';
import { DataProvider, useData } from './DataProvider';
import { UIProvider, useUI } from './UIProvider';
import { Sheet } from './Sheet';
import { dueActivityNotices, morningNotice } from '@/lib/reminders';

const NAV = [
  { href: '/', label: 'Mi día', icon: Sun },
  { href: '/calendario', label: 'Calendario', icon: CalendarDays },
  { href: '/listas', label: 'Listas', icon: ListChecks },
  { href: '/objetivos', label: 'Metas', icon: Target },
  { href: '/asistente', label: 'Asistente', icon: MessageCircleHeart },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <DataProvider>
      <UIProvider>
        <Shell>{children}</Shell>
      </UIProvider>
    </DataProvider>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { ready, error, reload, mode, online, pendingSync, toasts, dismissToast, snap } = useData();
  const { openCapture } = useUI();
  const isActive = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));

  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  // Atajo de teclado: "n" para anotar
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === 'n' && !e.metaKey && !e.ctrlKey && !/input|textarea|select/i.test(t.tagName) && !t.isContentEditable && !document.querySelector('.overlay')) {
        e.preventDefault();
        openCapture();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openCapture]);

  return (
    <div className="app">
      <nav className="sidebar" aria-label="Principal">
        <Link href="/" className="brand" aria-label="Mi Día, inicio"><Brand /></Link>
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="side-link" aria-current={isActive(href) ? 'page' : undefined}>
            <Icon /> {label === 'Metas' ? 'Objetivos' : label}
          </Link>
        ))}
        <Link href="/ajustes" className="side-link" aria-current={isActive('/ajustes') ? 'page' : undefined}>
          <Settings /> Ajustes
        </Link>
        <div className="side-spacer" />
        <p className="side-quote">{TAGLINE}</p>
      </nav>

      <div className="with-side">
        <main className={`main${path.startsWith('/calendario') ? ' wide' : ''}`}>
          {mode === 'demo' && ready && (
            <div className="banner">
              <Info /> Modo demostración: tus datos se guardan solo en este dispositivo.
            </div>
          )}
          {!online && (
            <div className="banner warn">
              <CloudOff /> Sin conexión. Puedes seguir usando la app; {pendingSync ? `${pendingSync} cambios se sincronizarán` : 'los cambios se sincronizan'} al volver internet.
            </div>
          )}
          {online && pendingSync > 0 && (
            <div className="banner"><RefreshCw /> Sincronizando {pendingSync} cambios…</div>
          )}
          {!ready ? (
            <div className="center-screen">
              <div style={{ textAlign: 'center' }}>
                <BrandMark size={56} />
                <div className="spinner" style={{ margin: '18px auto 0' }} />
              </div>
            </div>
          ) : error ? (
            <div className="card" style={{ textAlign: 'center' }}>
              <h2 className="h2">No pudimos cargar tus datos</h2>
              <p className="muted">{error}</p>
              <button className="btn btn-primary" onClick={() => void reload()}>Reintentar</button>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {ready && !error && !path.startsWith('/asistente') && (
        <button className="fab" onClick={() => openCapture()} aria-label="Anotar actividad" aria-keyshortcuts="n">
          <Plus strokeWidth={2.6} /> <span>Anotar</span>
        </button>
      )}

      <nav className="tabbar" aria-label="Principal">
        {NAV.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="tab" aria-current={isActive(href) ? 'page' : undefined}>
            <span className="tab-ico"><Icon /></span>
            {label}
          </Link>
        ))}
      </nav>

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div className="toast" key={t.id} role="status">
            <span className="grow">{t.text}</span>
            {t.action && (
              <button
                onClick={() => {
                  t.action!.run();
                  dismissToast(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>

      <Suspense>
        <QueryActions />
      </Suspense>
      <ForegroundReminders />
      {ready && !error && !snap.profile.onboarded && <Welcome />}
    </div>
  );
}

/** Abre la captura (?anotar=1) o una actividad (?a=id) desde accesos directos y notificaciones. */
function QueryActions() {
  const params = useSearchParams();
  const router = useRouter();
  const { ready, snap } = useData();
  const { openCapture, openEditor } = useUI();
  const done = useRef('');
  useEffect(() => {
    if (!ready) return;
    const key = params.toString();
    if (!key || done.current === key) return;
    done.current = key;
    if (params.get('anotar')) openCapture();
    const id = params.get('a');
    const a = id && snap.activities.find((x) => x.id === id);
    if (a) openEditor(a);
    router.replace(window.location.pathname);
  }, [ready, params, snap.activities, openCapture, openEditor, router]);
  return null;
}

/** Avisos mientras la app está abierta (también funcionan en modo demostración). */
function ForegroundReminders() {
  const { ready, snap, nowMin, toast } = useData();
  useEffect(() => {
    if (!ready || !snap.profile.id) return;
    const notices = [...dueActivityNotices(snap.activities, snap.profile), morningNotice(snap.activities, snap.profile)].filter(Boolean);
    if (!notices.length) return;
    let shown: string[] = [];
    try {
      shown = JSON.parse(localStorage.getItem('midia:shown') || '[]');
    } catch {}
    for (const n of notices) {
      if (!n || shown.includes(n.key)) continue;
      shown.push(n.key);
      toast(`🔔 ${n.title} — ${n.body}`);
      if (document.visibilityState !== 'visible' && 'Notification' in window && Notification.permission === 'granted') {
        navigator.serviceWorker?.getRegistration().then((reg) =>
          reg?.showNotification(n.title, { body: n.body, tag: n.tag, icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', data: { url: n.url } }),
        );
      }
    }
    try {
      localStorage.setItem('midia:shown', JSON.stringify(shown.slice(-300)));
    } catch {}
  }, [ready, nowMin, snap.activities, snap.profile, toast]);
  return null;
}

function Welcome() {
  const { snap, updateProfile } = useData();
  const [name, setName] = useState(snap.profile.display_name ?? '');
  const [start, setStart] = useState(snap.profile.day_start.slice(0, 5));
  const [end, setEnd] = useState(snap.profile.day_end.slice(0, 5));
  const finish = () => updateProfile({ display_name: name.trim() || null, day_start: start, day_end: end, onboarded: true });
  return (
    <Sheet title="Te damos la bienvenida" onClose={finish} footer={<button className="btn btn-primary btn-block" onClick={finish}>Empezar</button>}>
      <p className="muted" style={{ marginTop: -4 }}>
        Dos datos y listo. Así el saludo es tuyo y el planificador sabe en qué horario repartir tus actividades.
      </p>
      <div className="form-grid">
        <div className="field full">
          <label className="label" htmlFor="w-name">¿Cómo te llamamos?</label>
          <input id="w-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" maxLength={60} autoFocus />
        </div>
        <div className="field">
          <label className="label" htmlFor="w-start">Mi día empieza</label>
          <input id="w-start" type="time" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div className="field">
          <label className="label" htmlFor="w-end">y termina</label>
          <input id="w-end" type="time" className="input" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
      </div>
      <p className="tiny muted" style={{ marginTop: 14 }}>
        Puedes cambiar esto cuando quieras en Ajustes, donde también activas los avisos.
      </p>
    </Sheet>
  );
}

export function PageHeader({ title, eyebrow, actions }: { title: React.ReactNode; eyebrow?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="topbar">
      <div className="grow">
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="display" style={{ fontSize: 'clamp(1.7rem, 4.5vw, 2.2rem)' }}>{title}</h1>
      </div>
      <div className="actions">
        {actions}
        <Link href="/ajustes" className="icon-btn hide-desktop" aria-label="Ajustes"><Settings /></Link>
      </div>
    </header>
  );
}
