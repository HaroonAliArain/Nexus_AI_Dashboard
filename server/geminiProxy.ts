import { GoogleGenAI, Modality } from '@google/genai';

export type AiPart =
  | { text: string }
  | { inlineData: { data: string; mimeType: string } };

export type AiContent = {
  role?: string;
  parts: AiPart[];
};

export type GenerateBody = {
  model?: string;
  contents: AiContent[] | AiContent | { parts: AiPart[] };
  speech?: {
    voiceName?: string;
  };
};

export function getServerGeminiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim();
}

function createAi() {
  const key = getServerGeminiKey();
  if (!key) {
    const err = new Error('GEMINI_API_KEY missing on server');
    (err as Error & { status: number }).status = 503;
    throw err;
  }
  return new GoogleGenAI({ apiKey: key });
}

function normalizeContents(contents: GenerateBody['contents']) {
  if (Array.isArray(contents)) return contents;
  if (contents && typeof contents === 'object' && 'parts' in contents) {
    return [{ role: 'user', parts: contents.parts }];
  }
  return contents;
}

export async function runGenerate(body: GenerateBody): Promise<{ text: string; audioBase64?: string }> {
  const ai = createAi();
  const model = body.model || 'gemini-3-flash-preview';
  const contents = normalizeContents(body.contents);

  const config: Record<string, unknown> = {};
  if (body.speech) {
    config.responseModalities = [Modality.AUDIO];
    config.speechConfig = {
      voiceConfig: {
        prebuiltVoiceConfig: {
          voiceName: body.speech.voiceName || 'Kore',
        },
      },
    };
  }

  const result = await ai.models.generateContent({
    model,
    contents: contents as never,
    config: Object.keys(config).length ? (config as never) : undefined,
  });

  const text = result.text || '';
  const audioBase64 =
    result.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data ||
    undefined;

  return { text, audioBase64 };
}

export async function* runStream(body: GenerateBody): AsyncGenerator<string> {
  const ai = createAi();
  const model = body.model || 'gemini-3-flash-preview';
  const contents = normalizeContents(body.contents);

  const responseStream = await ai.models.generateContentStream({
    model,
    contents: contents as never,
  });

  for await (const chunk of responseStream) {
    const text = chunk.text;
    if (text) yield text;
  }
}

export function errorPayload(error: unknown): { status: number; error: string } {
  const message = error instanceof Error ? error.message : String(error);
  const status =
    typeof error === 'object' &&
    error &&
    'status' in error &&
    typeof (error as { status: unknown }).status === 'number'
      ? (error as { status: number }).status
      : message.includes('missing')
        ? 503
        : message.includes('leaked') || message.includes('PERMISSION_DENIED') || message.includes('403')
          ? 403
          : 500;

  return { status, error: message };
}
