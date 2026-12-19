import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/figtree';
import '@fontsource-variable/fraunces';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Mi Día', template: '%s · Mi Día' },
  description: 'Tu vida tiene muchas cosas importantes. Nosotros te ayudamos a organizarlas.',
  applicationName: 'Mi Día',
  appleWebApp: { capable: true, title: 'Mi Día', statusBarStyle: 'default' },
  icons: {
    icon: [{ url: '/icons/icon.svg', type: 'image/svg+xml' }, { url: '/icons/favicon-32.png', sizes: '32x32' }],
    apple: '/icons/apple-touch-icon.png',
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f2ec' },
    { media: '(prefers-color-scheme: dark)', color: '#111817' },
  ],
};

// Aplica tema y tamaño de letra guardados antes de pintar, para evitar parpadeos.
const PREFS_SCRIPT = `try{var t=localStorage.getItem('midia:theme')||'auto';var d=t==='dark'||(t==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';var s=localStorage.getItem('midia:size');if(s)document.documentElement.dataset.size=s;}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CL" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
