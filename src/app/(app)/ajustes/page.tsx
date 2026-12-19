'use client';

import { useEffect, useState } from 'react';
import { Bell, Download, LogOut, Smartphone, Trash2, Share } from 'lucide-react';
import { PageHeader } from '@/components/AppShell';
import { useData } from '@/components/DataProvider';
import { REMINDER_PRESETS } from '@/lib/reminders';
import { currentSubscription, disablePush, enablePush, isIOS, isStandalone, pushSupported } from '@/lib/pushClient';
import { resetDemo } from '@/lib/store';
import { browserTimeZone } from '@/lib/dates';

const ZONES = [
  'America/Santiago', 'America/Punta_Arenas', 'Pacific/Easter', 'America/Argentina/Buenos_Aires', 'America/Lima',
  'America/Bogota', 'America/Mexico_City', 'America/Caracas', 'America/Montevideo', 'America/Asuncion',
  'America/La_Paz', 'America/Guayaquil', 'America/Sao_Paulo', 'America/New_York', 'America/Los_Angeles', 'Europe/Madrid', 'UTC',
];

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <span className="switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span />
    </span>
  );
}

function Row({ title, hint, children }: { title: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="row between" style={{ padding: '12px 0', borderBottom: '1px solid var(--line-2)', gap: 16, flexWrap: 'wrap' }}>
      <div className="grow" style={{ minWidth: 180 }}>
        <div style={{ fontWeight: 650 }}>{title}</div>
        {hint && <div className="small muted">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

export default function SettingsPage() {
  const { snap, mode, email, updateProfile, toast } = useData();
  const p = snap.profile;
  const [name, setName] = useState(p.display_name ?? '');
  const [config, setConfig] = useState<{ ai: string | null; push: boolean } | null>(null);
  const [pushOn, setPushOn] = useState(false);
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>('default');
  const [theme, setTheme] = useState('auto');
  const [large, setLarge] = useState(false);
  const [installEvt, setInstallEvt] = useState<(Event & { prompt: () => Promise<void> }) | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [standalone, setStandalone] = useState(false);

  useEffect(() => {
    fetch('/api/config').then((r) => r.json()).then(setConfig).catch(() => setConfig({ ai: null, push: false }));
    setPerm(pushSupported() ? Notification.permission : 'unsupported');
    currentSubscription().then((s) => setPushOn(!!s));
    setTheme(localStorage.getItem('midia:theme') || 'auto');
    setLarge(localStorage.getItem('midia:size') === 'large');
    setStandalone(isStandalone());
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as Event & { prompt: () => Promise<void> });
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  function applyTheme(t: string) {
    setTheme(t);
    localStorage.setItem('midia:theme', t);
    const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }
  function applySize(v: boolean) {
    setLarge(v);
    localStorage.setItem('midia:size', v ? 'large' : 'normal');
    document.documentElement.dataset.size = v ? 'large' : 'normal';
  }

  async function togglePush(v: boolean) {
    if (!v) {
      await disablePush();
      setPushOn(false);
      return;
    }
    const r = await enablePush();
    setPerm(pushSupported() ? Notification.permission : 'unsupported');
    if (r === 'ok') {
      setPushOn(true);
      toast('Avisos activados en este dispositivo');
    } else if (r === 'denied') toast('El navegador bloqueó las notificaciones. Actívalas en la configuración del sitio.');
    else if (r === 'unsupported') toast(isIOS() && !isStandalone() ? 'En iPhone, primero instala la app en la pantalla de inicio.' : 'Este navegador no admite notificaciones.');
    else toast('No se pudieron activar los avisos. Inténtalo de nuevo.');
  }

  async function localPermission() {
    if (!pushSupported()) return;
    const r = await Notification.requestPermission();
    setPerm(r);
  }

  async function testPush() {
    const r = await fetch('/api/push/test', { method: 'POST' });
    toast(r.ok ? 'Aviso de prueba enviado' : 'No se pudo enviar el aviso de prueba');
  }

  function exportData() {
    const blob = new Blob([JSON.stringify({ exportado: new Date().toISOString(), ...snap }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mi-dia-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function deleteAll() {
    if (mode === 'demo') {
      resetDemo();
      location.reload();
      return;
    }
    const r = await fetch('/api/account', { method: 'DELETE' });
    if (r.ok) location.href = '/login';
    else toast('No se pudo eliminar la cuenta. Escríbenos si el problema sigue.');
  }

  return (
    <>
      <PageHeader title="Ajustes" />

      <section className="card">
        <h2 className="h2">Perfil</h2>
        <Row title="Tu nombre" hint="Para saludarte">
          <input className="input" style={{ maxWidth: 220 }} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name !== (p.display_name ?? '') && updateProfile({ display_name: name.trim() || null })} maxLength={60} aria-label="Tu nombre" />
        </Row>
        {email && <Row title="Correo" hint={email}><span /></Row>}
        <Row title="Zona horaria" hint="Define a qué hora llegan tus avisos">
          <select className="select" style={{ maxWidth: 240 }} value={p.timezone} onChange={(e) => updateProfile({ timezone: e.target.value })} aria-label="Zona horaria">
            {[...new Set([p.timezone, browserTimeZone(), ...ZONES])].map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
          </select>
        </Row>
      </section>

      <section className="card">
        <h2 className="h2">Mi jornada</h2>
        <Row title="Horario del día" hint="El planificador reparte tus actividades dentro de este horario">
          <div className="row">
            <input type="time" className="input" style={{ width: 120 }} value={p.day_start.slice(0, 5)} onChange={(e) => e.target.value && updateProfile({ day_start: e.target.value })} aria-label="Inicio del día" />
            <span className="muted">a</span>
            <input type="time" className="input" style={{ width: 120 }} value={p.day_end.slice(0, 5)} onChange={(e) => e.target.value && updateProfile({ day_end: e.target.value })} aria-label="Fin del día" />
          </div>
        </Row>
        <Row title="Margen entre actividades" hint="Tiempo para trasladarte o respirar">
          <select className="select" style={{ width: 140 }} value={p.buffer_minutes} onChange={(e) => updateProfile({ buffer_minutes: Number(e.target.value) })} aria-label="Margen">
            {[0, 5, 10, 15, 20, 30, 45].map((m) => <option key={m} value={m}>{m ? `${m} min` : 'Sin margen'}</option>)}
          </select>
        </Row>
        <Row title="Aviso predeterminado" hint="Para actividades con hora">
          <select className="select" style={{ width: 180 }} value={p.default_reminder_minutes} onChange={(e) => updateProfile({ default_reminder_minutes: Number(e.target.value) })} aria-label="Aviso predeterminado">
            {REMINDER_PRESETS.filter((r) => r.value <= 1440).map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </Row>
      </section>

      <section className="card">
        <h2 className="h2">Avisos</h2>
        {mode === 'cloud' && config?.push ? (
          <>
            <Row
              title="Notificaciones en este dispositivo"
              hint={
                perm === 'unsupported'
                  ? isIOS() && !standalone
                    ? 'En iPhone, instala primero la app en la pantalla de inicio (abajo te explicamos cómo).'
                    : 'Este navegador no admite notificaciones.'
                  : perm === 'denied'
                    ? 'Bloqueadas en el navegador: actívalas en la configuración del sitio.'
                    : 'Te avisamos aunque la app esté cerrada.'
              }
            >
              <Toggle checked={pushOn} onChange={togglePush} label="Notificaciones" />
            </Row>
            {pushOn && (
              <Row title="Probar" hint="Envía un aviso ahora a este dispositivo">
                <button className="btn btn-sm btn-ghost" onClick={testPush}><Bell /> Enviar prueba</button>
              </Row>
            )}
          </>
        ) : (
          <Row
            title="Avisos con la app abierta"
            hint={mode === 'demo' ? 'En modo demostración los avisos llegan mientras la app está abierta. Con una cuenta llegan aunque esté cerrada.' : 'Las notificaciones push aún no están configuradas en el servidor.'}
          >
            {perm === 'granted' ? <span className="tag ok">Permitidos</span> : perm === 'unsupported' ? <span className="tag">No disponible</span> : <button className="btn btn-sm btn-ghost" onClick={localPermission}><Bell /> Permitir</button>}
          </Row>
        )}
        <Row title="Resumen de la mañana" hint="Lo más importante del día, en un solo aviso">
          <div className="row">
            <input type="time" className="input" style={{ width: 120 }} value={p.morning_summary_time.slice(0, 5)} disabled={!p.morning_summary} onChange={(e) => e.target.value && updateProfile({ morning_summary_time: e.target.value })} aria-label="Hora del resumen" />
            <Toggle checked={p.morning_summary} onChange={(v) => updateProfile({ morning_summary: v })} label="Resumen de la mañana" />
          </div>
        </Row>
      </section>

      <section className="card">
        <h2 className="h2">Apariencia</h2>
        <Row title="Tema">
          <div className="seg" role="group" aria-label="Tema">
            {[['auto', 'Auto'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([k, l]) => (
              <button key={k} aria-pressed={theme === k} onClick={() => applyTheme(k)}>{l}</button>
            ))}
          </div>
        </Row>
        <Row title="Letra grande" hint="Más fácil de leer">
          <Toggle checked={large} onChange={applySize} label="Letra grande" />
        </Row>
      </section>

      <section className="card">
        <h2 className="h2">Asistente con IA</h2>
        <Row
          title="Permitir que use mi agenda"
          hint={config?.ai ? 'Envía tus actividades y objetivos al servicio de IA solo cuando le escribes. No se guardan conversaciones.' : 'La IA no está configurada en el servidor; el asistente funciona en modo básico.'}
        >
          <Toggle checked={p.ai_consent} onChange={(v) => updateProfile({ ai_consent: v })} label="Permitir IA" />
        </Row>
      </section>

      {!standalone && (
        <section className="card">
          <h2 className="h2">Instalar la app</h2>
          {installEvt ? (
            <Row title="Agregar a tu pantalla de inicio" hint="Se abre como una app, sin barra del navegador">
              <button className="btn btn-sm btn-primary" onClick={() => installEvt.prompt()}><Smartphone /> Instalar</button>
            </Row>
          ) : isIOS() ? (
            <p className="small" style={{ marginBottom: 0 }}>
              En iPhone o iPad: abre esta página en Safari, toca <Share size={14} style={{ verticalAlign: -2 }} /> <b>Compartir</b> y luego <b>Agregar a pantalla de inicio</b>. Así también podrás recibir notificaciones.
            </p>
          ) : (
            <p className="small muted" style={{ marginBottom: 0 }}>Desde el menú del navegador elige «Instalar app» o «Agregar a la pantalla de inicio».</p>
          )}
        </section>
      )}

      <section className="card">
        <h2 className="h2">Tus datos</h2>
        <Row title="Descargar mis datos" hint="Todas tus actividades, listas y objetivos en un archivo">
          <button className="btn btn-sm btn-ghost" onClick={exportData}><Download /> Exportar</button>
        </Row>
        <Row title={mode === 'demo' ? 'Reiniciar la demostración' : 'Eliminar mi cuenta'} hint={mode === 'demo' ? 'Vuelve a los datos de ejemplo' : 'Borra tu cuenta y todos tus datos de forma permanente'}>
          <button className="btn btn-sm btn-danger" onClick={() => (confirmDelete ? deleteAll() : setConfirmDelete(true))}>
            <Trash2 /> {confirmDelete ? 'Confirmar' : mode === 'demo' ? 'Reiniciar' : 'Eliminar'}
          </button>
        </Row>
        {confirmDelete && mode === 'cloud' && <p className="small" style={{ color: 'var(--danger)' }}>Esto no se puede deshacer. Toca «Confirmar» para eliminar todo.</p>}
        {mode === 'cloud' && (
          <form action="/auth/signout" method="post" style={{ marginTop: 14 }}>
            <button className="btn btn-ghost btn-block"><LogOut /> Cerrar sesión</button>
          </form>
        )}
      </section>
      <p className="tiny muted" style={{ textAlign: 'center', marginTop: 20 }}>Mi Día · v1.0</p>
    </>
  );
}
