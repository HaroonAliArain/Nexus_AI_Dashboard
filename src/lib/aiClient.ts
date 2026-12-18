export type AiPart =
  | { text: string }
  | { inlineData: { data: string; mimeType: string } };

export type AiContent = {
  role?: string;
  parts: AiPart[];
};

type GenerateInput = {
  model?: string;
  contents: AiContent[] | AiContent | { parts: AiPart[] };
  speech?: { voiceName?: string };
};

async function readError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (data?.error) return data.error;
  } catch {
    // ignore
  }
  return `AI request failed (${res.status})`;
}

export async function aiGenerate(
  input: GenerateInput,
  signal?: AbortSignal
): Promise<{ text: string; audioBase64?: string }> {
  const res = await fetch('/api/ai/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal,
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json() as Promise<{ text: string; audioBase64?: string }>;
}

export async function* aiStream(
  input: GenerateInput,
  signal?: AbortSignal
): AsyncGenerator<string> {
  const res = await fetch('/api/ai/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal,
  });
  if (!res.ok) throw new Error(await readError(res));
  if (!res.body) throw new Error('No stream body returned');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const data = JSON.parse(trimmed) as { text?: string; error?: string };
      if (data.error) throw new Error(data.error);
      if (data.text) yield data.text;
    }
  }

  const tail = buffer.trim();
  if (tail) {
    const data = JSON.parse(tail) as { text?: string; error?: string };
    if (data.error) throw new Error(data.error);
    if (data.text) yield data.text;
  }
}

export async function checkAiConfigured(): Promise<boolean> {
  try {
    const res = await fetch('/api/config/status', { method: 'GET' });
    if (!res.ok) return false;
    const data = (await res.json()) as { gemini?: boolean };
    return Boolean(data.gemini);
  } catch {
    return false;
  }
}
