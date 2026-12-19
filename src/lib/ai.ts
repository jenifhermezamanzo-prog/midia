import 'server-only';

// Proveedor de IA configurable por variables de entorno:
//   AI_PROVIDER = anthropic | openai | none   (opcional: se deduce de la clave disponible)
//   AI_MODEL    = modelo (opcional)

export type Provider = 'anthropic' | 'openai';
export interface AIConfig {
  provider: Provider;
  model: string;
  key: string;
}
export interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
}

const DEFAULT_MODEL: Record<Provider, string> = {
  anthropic: 'claude-haiku-5-5',
  openai: 'gpt-4.1-mini',
};

export function aiConfig(): AIConfig | null {
  const wanted = (process.env.AI_PROVIDER ?? '').toLowerCase().trim();
  if (wanted === 'none') return null;
  const anthropic = process.env.ANTHROPIC_API_KEY?.trim();
  const openai = process.env.OPENAI_API_KEY?.trim();
  let provider: Provider | null = null;
  if (wanted === 'anthropic' && anthropic) provider = 'anthropic';
  else if (wanted === 'openai' && openai) provider = 'openai';
  else if (!wanted) provider = anthropic ? 'anthropic' : openai ? 'openai' : null;
  if (!provider) return null;
  return {
    provider,
    model: process.env.AI_MODEL?.trim() || DEFAULT_MODEL[provider],
    key: (provider === 'anthropic' ? anthropic : openai)!,
  };
}

export async function aiComplete(opts: { system: string; messages: ChatMsg[]; maxTokens?: number; json?: boolean }): Promise<string> {
  const cfg = aiConfig();
  if (!cfg) throw new Error('IA no configurada');
  const maxTokens = opts.maxTokens ?? 1200;
  const signal = AbortSignal.timeout(30000);

  if (cfg.provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': cfg.key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({ model: cfg.model, max_tokens: maxTokens, system: opts.system, messages: opts.messages }),
    });
    if (!res.ok) throw new Error(`Anthropic ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    return (data.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('');
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.key}` },
    body: JSON.stringify({
      model: cfg.model,
      max_completion_tokens: maxTokens,
      messages: [{ role: 'system', content: opts.system }, ...opts.messages],
      ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? '';
}

/** Extrae el primer objeto JSON de una respuesta (tolera ```json … ```). */
export function extractJSON<T = unknown>(text: string): T | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(body.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
