/** Read Vite-exposed env (envPrefix) with optional process fallback for Node. */
export function readEnv(name: string): string {
  try {
    const meta = import.meta.env as Record<string, unknown>;
    const fromMeta = meta?.[name];
    if (typeof fromMeta === 'string' && fromMeta.trim()) return fromMeta.trim();
  } catch {
    // ignore
  }

  try {
    if (typeof process !== 'undefined' && process.env) {
      const fromProcess = process.env[name];
      if (typeof fromProcess === 'string' && fromProcess.trim()) return fromProcess.trim();
    }
  } catch {
    // ignore
  }

  return '';
}

/** @deprecated Gemini keys must stay on the server. Use /api/ai/* instead. */
export function getGeminiApiKey(): string {
  return '';
}
