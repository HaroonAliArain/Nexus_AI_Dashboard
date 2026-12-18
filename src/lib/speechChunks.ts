/** Soft cap keeps TTS waits comfortable; scripts are split into smaller spoken parts. */
export const SPEECH_MAX_CHARS = 900;
export const SPEECH_CHUNK_CHARS = 220;

export function splitSpeechScript(text: string, maxChunk = SPEECH_CHUNK_CHARS): string[] {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (!cleaned) return [];
  if (cleaned.length <= maxChunk) return [cleaned];

  const sentences = cleaned.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) ?? [cleaned];
  const chunks: string[] = [];
  let buffer = '';

  const flush = () => {
    if (buffer.trim()) chunks.push(buffer.trim());
    buffer = '';
  };

  for (const sentence of sentences) {
    const next = buffer ? `${buffer}${sentence}` : sentence;
    if (next.length <= maxChunk) {
      buffer = next;
      continue;
    }
    flush();
    if (sentence.length <= maxChunk) {
      buffer = sentence;
      continue;
    }
    for (let i = 0; i < sentence.length; i += maxChunk) {
      chunks.push(sentence.slice(i, i + maxChunk).trim());
    }
  }
  flush();
  return chunks.filter(Boolean);
}

export function estimateSpeechSeconds(charCount: number): number {
  const chunks = Math.max(1, Math.ceil(charCount / SPEECH_CHUNK_CHARS));
  return chunks * 4;
}

export function decodeBase64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function createWavFromPcm(pcmParts: Uint8Array[]): Blob {
  let dataLength = 0;
  for (const part of pcmParts) dataLength += part.byteLength;

  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  view.setUint32(0, 0x52494646, false);
  view.setUint32(4, 36 + dataLength, true);
  view.setUint32(8, 0x57415645, false);
  view.setUint32(12, 0x666d7420, false);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 24000, true);
  view.setUint32(28, 24000 * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(36, 0x64617461, false);
  view.setUint32(40, dataLength, true);

  const bytes = new Uint8Array(44 + dataLength);
  bytes.set(new Uint8Array(header), 0);
  let offset = 44;
  for (const part of pcmParts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return new Blob([bytes], { type: 'audio/wav' });
}
