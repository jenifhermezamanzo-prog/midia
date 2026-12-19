# Mi Día · Organización personal

> Tu vida tiene muchas cosas importantes. Nosotros te ayudamos a organizarlas.

Aplicación web progresiva (PWA) para organizar la vida diaria. Se puede instalar en el celular y también se usa desde el computador. Está construida con **Next.js 16 + React 19 + Supabase**, recibe notificaciones push y trae un asistente con IA configurable (Anthropic u OpenAI).

---

## Qué incluye

| Área | Funciones |
|---|---|
| **Mi día** | Saludo personalizado, agenda del día, pendientes, completadas, tiempo libre real, lo más importante, próximos 7 días, cumpleaños del día |
| **Anotar en segundos** | Texto libre o dictado por voz (es-CL). Separa las actividades, entiende fechas y horas como se dicen en Chile («pasado mañana», «a las 4 de la tarde», «todos los martes») y pide la hora solo cuando falta. Funciona sin IA y la IA lo mejora cuando está configurada |
| **¿Lo movemos?** | Lo que quedó sin hacer no aparece en rojo. Se mueve con un toque a hoy, mañana u otro día, o se reparte automáticamente |
| **Hoy no me da** | Deja solo lo esencial del día y reparte el resto según el espacio libre de los días siguientes |
| **Planificador** | Ubica en huecos libres lo que no tiene hora, deja márgenes entre actividades, detecta cruces de horario y no llena más del 85 % del tiempo libre |
| **Calendario** | Vistas de día (línea de tiempo), semana y mes, con repeticiones y colores por categoría |
| **Recordatorios** | Varios avisos por actividad (de «a la hora» a «1 semana antes»), avisos de vencimientos y resumen de la mañana. Usan push con la app cerrada y avisos internos con la app abierta |
| **Listas y categorías** | Listas personalizadas (compras, casa…) y categorías editables con color e ícono |
| **Objetivos** | Metas de corto, mediano y largo plazo, divididas en pasos con progreso. Cada paso se puede agendar, y al completar la actividad agendada el paso se marca solo |
| **Asistente** | Chat que usa la agenda real (con permiso explícito). Propone cambios y la persona los revisa antes de aplicarlos. Sin IA funciona un modo básico |
| **Privacidad** | Seguridad por fila (cada persona ve solo sus datos), exportación de los datos a JSON y eliminación de la cuenta |
| **Accesibilidad** | Letra grande, tema claro u oscuro, navegación con teclado (tecla `n` para anotar) y lectores de pantalla |
| **Sin conexión** | La app abre sin internet y guarda los cambios en una cola que se sincroniza al volver la conexión |

---

## Probar en tu computador (5 minutos)

Requisito: Node.js 20 o superior.

```bash
npm install
npm run dev
```

Abre http://localhost:3000. **Sin variables de Supabase, la app funciona en modo demostración**: trae datos de ejemplo y lo guarda todo en el navegador. Sirve para conocerla antes de configurar nada.

```bash
npm test          # 27 pruebas: intérprete, planificador, avisos, zonas horarias, asistente
npm run build     # compilación de producción
```

---

## Publicar en internet (Supabase + Vercel)

Las cuentas de Supabase, Vercel y GitHub tienen planes gratuitos suficientes para empezar.

### 1. Supabase (base de datos y cuentas)

1. Crea un proyecto en https://supabase.com. Para Chile conviene la región **South America (São Paulo)**.
2. Ve a **SQL Editor**, pega el contenido de `supabase/migrations/0001_init.sql` y ejecútalo. Esto crea las tablas, la seguridad por fila y los datos iniciales que recibe cada cuenta nueva.
3. Ve a **Authentication → URL Configuration**:
   - **Site URL**: la dirección de tu app (por ejemplo `https://mi-dia.vercel.app`). Puedes completarla después del paso 4.
   - **Redirect URLs**: agrega `https://TU-APP.vercel.app/auth/callback` y `http://localhost:3000/auth/callback`.
4. En **Project Settings → API Keys** copia la URL del proyecto, la clave **publishable** (o *anon*) y la clave **secret** (o *service_role*).
5. *(Opcional)* En **Authentication → Email Templates** puedes traducir los correos al español.
6. *(Opcional, Google)* Activa Google en **Authentication → Providers** y después define `NEXT_PUBLIC_GOOGLE_AUTH=true`.

### 2. Claves para notificaciones push

```bash
npm run vapid
```

Guarda la *Public Key* y la *Private Key* que aparecen.

### 3. GitHub

Crea un repositorio privado y sube esta carpeta (ya viene con un commit inicial):

```bash
git remote add origin https://github.com/TU-USUARIO/mi-dia.git
git push -u origin main
```

### 4. Vercel

1. En https://vercel.com → **Add New → Project** → importa el repositorio.
2. En **Environment Variables** agrega:

| Variable | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | clave publishable / anon |
| `SUPABASE_SECRET_KEY` | clave secret / service_role (**nunca la compartas**) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Public Key del paso 2 |
| `VAPID_PRIVATE_KEY` | Private Key del paso 2 |
| `VAPID_SUBJECT` | `mailto:tu-correo@dominio.cl` |
| `CRON_SECRET` | un texto largo y aleatorio (ej. `openssl rand -hex 32`) |
| `AI_PROVIDER` | `anthropic` u `openai` |
| `ANTHROPIC_API_KEY` o `OPENAI_API_KEY` | la clave del proveedor elegido |
| `AI_MODEL` | *(opcional)* por defecto `claude-haiku-5-5` u `gpt-4.1-mini` |
| `AI_DAILY_LIMIT` | *(opcional)* consultas por persona al día, por defecto 60 |

3. **Deploy**. Cuando termine, copia la URL y vuelve al paso 1.3 si dejaste pendiente la Site URL.

### 5. Activar los recordatorios automáticos

1. Abre `supabase/cron.sql` y reemplaza `https://TU-APP.vercel.app` y `TU_CRON_SECRET` por tus valores.
2. Ejecútalo en el **SQL Editor** de Supabase. Desde ese momento Supabase llama cada minuto a `/api/cron/reminders`, que envía los avisos que correspondan.
3. Para revisar que funciona: `select * from cron.job_run_details order by start_time desc limit 5;`

### 6. Probar

Crea una cuenta. Luego ve a **Ajustes → Notificaciones en este dispositivo** y toca **Enviar prueba**.

> **iPhone:** las notificaciones push solo funcionan con la app instalada. Abre la página en Safari, toca Compartir → «Agregar a pantalla de inicio» y actívalas desde la app instalada (requiere iOS 16.4 o superior). En Android y en computador funcionan directamente en el navegador.

---

## Arquitectura

```
src/
├─ app/
│  ├─ (app)/            Pantallas: Mi día, calendario, listas, objetivos, asistente, ajustes
│  ├─ login/            Ingreso: contraseña, enlace por correo o Google
│  ├─ auth/             Callback de Supabase y cierre de sesión
│  └─ api/
│     ├─ parse/         Texto libre → actividades (IA con respaldo de reglas)
│     ├─ assistant/     Asistente conversacional
│     ├─ cron/reminders Envío de avisos push (lo llama pg_cron cada minuto)
│     ├─ push/test      Aviso de prueba
│     ├─ account/       Eliminar cuenta
│     └─ config/        Qué servicios están activos
├─ components/          Interfaz: hojas modales, editor, captura, planificador
├─ lib/
│  ├─ parser.ts         Intérprete de español (fechas, horas, repeticiones, categorías)
│  ├─ planner.ts        Planificación, cruces, carga del día, reparto en varios días
│  ├─ reminders.ts      Cálculo de avisos y resumen matinal (zona horaria del usuario)
│  ├─ assistant.ts      Contexto para la IA y asistente básico sin IA
│  ├─ ai.ts             Proveedor de IA configurable (Anthropic / OpenAI)
│  ├─ sanitize.ts       Validación de todo lo que devuelve la IA
│  └─ store/            Datos: Supabase con cola sin conexión, o modo demostración
└─ proxy.ts             Protege las rutas y refresca la sesión
supabase/
├─ migrations/0001_init.sql   Tablas, RLS, datos iniciales, contador de uso de IA
├─ cron.sql                   Programación de recordatorios
└─ tests/                     Pruebas de aislamiento entre cuentas (Postgres)
public/sw.js            Service worker: sin conexión y notificaciones
```

**Decisiones principales**

- **Multiusuario seguro:** todas las tablas tienen RLS y la columna `user_id`. Las políticas también impiden usar listas, categorías o metas de otra cuenta aunque se conozca su id.
- **Fechas en la zona del usuario:** cada actividad guarda la fecha y la hora locales. El servidor las convierte con la zona horaria del perfil (por defecto `America/Santiago`), así los avisos llegan a la hora correcta aunque cambie el horario de verano.
- **Repeticiones:** la actividad guarda su próxima ocurrencia. Al completarla se crea un registro «hecho» y la serie avanza.
- **Avisos sin duplicados:** `notification_log` registra cada aviso antes de enviarlo, por lo que dos ejecuciones simultáneas del cron nunca envían el mismo.
- **La IA nunca actúa sola:** sus propuestas se validan (`sanitize.ts`) y la persona las confirma. Las actividades se envían con referencias cortas (`a1`, `a2`…), no con sus ids reales.
- **Costos de IA controlados:** límite diario por persona (`AI_DAILY_LIMIT`). En modo demostración la IA queda apagada en producción salvo que se defina `DEMO_AI=true`.

---

## Próximos pasos sugeridos para el SaaS

- **Planes y cobro:** por ejemplo Flow o Mercado Pago en Chile, o Stripe, con un plan gratuito y otro con más consultas de IA.
- **Listas compartidas con la familia** (la mejora 8 de la propuesta). La tabla `lists` ya está preparada para agregar miembros.
- **Vencimientos chilenos precargados:** permiso de circulación, revisión técnica, Operación Renta.
- **Integración con Google Calendar o Outlook** (solo lectura al principio).
- **Analítica de uso** respetuosa de la privacidad (por ejemplo Plausible).
- **Términos de uso y política de privacidad** conforme a la Ley 19.628 y a la Ley 21.719 de protección de datos personales, antes de abrir el registro al público.
