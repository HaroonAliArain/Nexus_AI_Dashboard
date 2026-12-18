import React, { useEffect, useMemo, useState } from 'react';
import { Mic2, Play, Download, Loader2, Volume2, Settings2, Square } from 'lucide-react';
import { GoogleGenAI, Modality } from '@google/genai';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

import { useAuth } from './AuthProvider';
import { db, handleFirestoreError } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { assertGeminiConfigured, handleAIError } from '../lib/aiUtils';
import { getGeminiApiKey } from '../lib/env';
import { isAbortError, useAbortableRequest } from '../lib/abortUtils';
import {
  SPEECH_MAX_CHARS,
  createWavFromPcm,
  decodeBase64ToBytes,
  estimateSpeechSeconds,
  splitSpeechScript,
} from '../lib/speechChunks';
import { toast } from 'sonner';
import { CopyOutputButton } from './CopyOutputButton';

export function SpeechGenView() {
  const { user } = useAuth();
  const { begin: beginRequest, abort, isMounted } = useAbortableRequest();
  const [text, setText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [selectedVoice, setSelectedVoice] = useState('Kore');
  const [mood, setMood] = useState('Professional');
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [elapsedSec, setElapsedSec] = useState(0);

  const voices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
  const moods = ['Professional', 'Cheerful', 'Calm', 'Urgent', 'Friendly'];

  const charCount = text.length;
  const nearLimit = charCount >= SPEECH_MAX_CHARS * 0.8;
  const estimatedSec = useMemo(() => estimateSpeechSeconds(charCount || 1), [charCount]);
  const chunkPreview = useMemo(() => splitSpeechScript(text).length, [text]);

  useEffect(() => {
    if (!isGenerating) {
      setElapsedSec(0);
      return;
    }
    const started = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - started) / 1000));
    }, 400);
    return () => window.clearInterval(id);
  }, [isGenerating]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const handleGenerate = async () => {
    if (!text.trim() || !user) return;
    if (!assertGeminiConfigured()) return;

    const script = text.trim();
    const chunks = splitSpeechScript(script);
    if (chunks.length === 0) return;

    const controller = beginRequest();
    setIsGenerating(true);
    setProgress({ current: 0, total: chunks.length });
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }

    try {
      const ai = new GoogleGenAI({ apiKey: getGeminiApiKey() });
      const pcmParts: Uint8Array[] = [];

      for (let i = 0; i < chunks.length; i++) {
        if (controller.signal.aborted || !isMounted()) return;
        if (isMounted()) setProgress({ current: i + 1, total: chunks.length });

        const prompt = `Say ${mood.toLowerCase()}: ${chunks[i]}`;
        const response = await ai.models.generateContent({
          model: 'gemini-3.1-flash-tts-preview',
          contents: [{ parts: [{ text: prompt }] }],
          config: {
            abortSignal: controller.signal,
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: selectedVoice },
              },
            },
          },
        });

        if (controller.signal.aborted || !isMounted()) return;

        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!base64Audio) {
          toast.error('No audio returned', {
            description: 'Nexus AI skipped a speech part. Try a shorter script.',
          });
          return;
        }
        pcmParts.push(decodeBase64ToBytes(base64Audio));
      }

      if (controller.signal.aborted || !isMounted()) return;

      const blob = createWavFromPcm(pcmParts);
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);

      try {
        await addDoc(collection(db, 'users', user.uid, 'speech_usage'), {
          timestamp: serverTimestamp(),
          voice: selectedVoice,
          mood: mood,
          textSnippet: script.slice(0, 50),
          chunkCount: chunks.length,
        });
      } catch (e) {
        handleFirestoreError(e, 'create', 'speech_usage');
      }
    } catch (error) {
      if (isAbortError(error)) {
        if (isMounted()) toast.message('Speech generation stopped');
        return;
      }
      handleAIError(error);
    } finally {
      if (isMounted()) {
        setIsGenerating(false);
        setProgress({ current: 0, total: 0 });
      }
    }
  };

  const onScriptChange = (value: string) => {
    setText(value.slice(0, SPEECH_MAX_CHARS));
  };

  const progressPct =
    progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 0;

  return (
    <div className="page-shell">
      <div className="page-header flex-wrap">
        <div className="page-icon">
          <Mic2 className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl font-semibold text-ink">Speech</h2>
          <p className="text-sm text-muted">
            Short scripts generate faster — longer text is split into smaller parts
          </p>
        </div>
      </div>

      <div className="mb-10 grid grid-cols-1 gap-6 lg:mb-12 lg:grid-cols-3 lg:gap-8">
        <div className="order-1 space-y-5 lg:col-span-2 lg:order-1">
          <div className="panel-olive p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold uppercase tracking-[0.14em] text-olive">
                Script
              </label>
              <span className={cn('text-xs font-medium', nearLimit ? 'text-olive' : 'text-muted')}>
                {charCount}/{SPEECH_MAX_CHARS}
              </span>
            </div>
            <div className="relative">
              <textarea
                value={text}
                onChange={(e) => onScriptChange(e.target.value)}
                maxLength={SPEECH_MAX_CHARS}
                placeholder="Keep scripts concise for quicker speech…"
                className="h-40 w-full resize-none rounded-xl border border-olive/30 bg-cream px-3.5 py-3 pr-12 text-sm text-ink outline-none placeholder:text-muted focus:border-olive focus:ring-2 focus:ring-olive/20 sm:h-48"
              />
              {text.trim() ? (
                <div className="absolute right-2 top-2">
                  <CopyOutputButton text={text} title="Copy script" />
                </div>
              ) : null}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              <span>
                ~{estimatedSec}s wait · {chunkPreview || 1} part{chunkPreview === 1 ? '' : 's'}
              </span>
              <span>Longer scripts are spoken in short chunks so waits stay clear.</span>
            </div>

            <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted">
                24 kHz mono WAV · {selectedVoice} · {mood}
              </p>
              {isGenerating ? (
                <button
                  type="button"
                  onClick={() => {
                    abort();
                    toast.message('Stopping speech…');
                  }}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-charcoal/30 bg-paper px-4 text-sm font-semibold text-ink transition-colors hover:bg-cream sm:h-auto sm:w-auto"
                >
                  <Square className="h-4 w-4 fill-current" />
                  Cancel
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={!text.trim()}
                  className="btn-olive h-11 w-full text-cream sm:h-auto sm:w-auto"
                >
                  <Play className="h-4 w-4 text-cream" />
                  <span className="font-semibold text-cream">Generate voice</span>
                </button>
              )}
            </div>
          </div>

          <AnimatePresence>
            {isGenerating ? (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="panel-olive border-olive/30 p-4 sm:p-5"
              >
                <div className="mb-3 flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-olive text-cream">
                    <Loader2 className="h-5 w-5 animate-spin" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">
                      Generating part {Math.max(progress.current, 1)} of {Math.max(progress.total, 1)}
                    </p>
                    <p className="text-sm text-muted">
                      {elapsedSec}s elapsed · about {estimatedSec}s total for this script
                    </p>
                  </div>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-olive/15">
                  <div
                    className="h-full rounded-full bg-olive transition-[width] duration-300 ease-out"
                    style={{ width: `${Math.max(progressPct, 8)}%` }}
                  />
                </div>
              </motion.div>
            ) : audioUrl ? (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="panel-olive border-olive/30 p-4 sm:p-5"
              >
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-olive text-cream">
                    <Volume2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">Generated voice</p>
                    <p className="truncate text-sm text-muted">
                      Ready to play · {selectedVoice} · {mood}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <audio controls src={audioUrl} className="w-full flex-1" />
                  <a
                    href={audioUrl}
                    download="generated-speech.wav"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-olive bg-olive px-4 text-sm font-semibold text-cream transition-colors hover:bg-olive-soft"
                  >
                    <Download className="h-4 w-4 text-cream" />
                    <span className="text-cream">Download WAV</span>
                  </a>
                </div>
              </motion.div>
            ) : (
              <div className="dropzone flex min-h-[140px] flex-col items-center justify-center p-6 text-center">
                <Volume2 className="mb-2 h-8 w-8 text-olive/45" />
                <p className="font-medium text-ink">No voice yet</p>
                <p className="mt-1 text-sm text-muted">Write a short script and generate to hear it here.</p>
              </div>
            )}
          </AnimatePresence>
        </div>

        <div className="order-2 panel-olive p-4 sm:p-5 lg:order-2">
          <div className="mb-5 flex items-center gap-2 border-b border-olive/20 pb-3">
            <Settings2 className="h-4 w-4 text-olive" />
            <h3 className="text-sm font-semibold text-ink">Voice options</h3>
          </div>

          <div className="space-y-5">
            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.12em] text-muted">
                Voice
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
                {voices.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setSelectedVoice(v)}
                    disabled={isGenerating}
                    className={cn(
                      'rounded-lg border px-3 py-2.5 text-center text-sm font-medium transition-colors disabled:opacity-50',
                      selectedVoice === v
                        ? 'border-olive bg-olive text-cream'
                        : 'border-border bg-cream text-ink hover:border-olive/40'
                    )}
                  >
                    <span className={selectedVoice === v ? 'text-cream' : 'text-ink'}>{v}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.12em] text-muted">
                Tone
              </label>
              <select
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                disabled={isGenerating}
                className="w-full cursor-pointer rounded-xl border border-olive/30 bg-cream px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-olive focus:ring-2 focus:ring-olive/20 disabled:opacity-50"
              >
                {moods.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <p className="rounded-lg border border-olive/15 bg-cream/70 px-3 py-2.5 text-xs leading-relaxed text-muted">
              Tip: under ~220 characters finishes in one pass. Longer scripts run in parts with a live
              progress bar — leave the page and generation stops.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
