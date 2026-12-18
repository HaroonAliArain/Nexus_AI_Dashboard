import { GoogleGenAI } from '@google/genai';
import { Camera, Image as ImageIcon, RefreshCw, Square, Upload, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';
import React, { useState, useRef } from 'react';
import { cn } from '../lib/utils';

import { db, handleFirestoreError } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth } from './AuthProvider';
import { assertGeminiConfigured, handleAIError } from '../lib/aiUtils';
import { getGeminiApiKey } from '../lib/env';
import { isAbortError, useAbortableRequest } from '../lib/abortUtils';
import { toast } from 'sonner';
import { CopyOutputButton } from './CopyOutputButton';

const ai = new GoogleGenAI({ apiKey: getGeminiApiKey() });

export function VisionView() {
  const { user } = useAuth();
  const { begin: beginRequest, abort, isMounted } = useAbortableRequest();
  const [image, setImage] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const clearImage = () => {
    setImage(null);
    setAnalysis(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Invalid file type', { description: 'Please upload a PNG, JPG, or WEBP image.' });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Image too large', { description: 'Keep uploads under 10MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      if (typeof result !== 'string') {
        toast.error('Could not read image');
        return;
      }
      setImage(result);
      setAnalysis(null);
    };
    reader.onerror = () => toast.error('Upload failed', { description: file.name });
    reader.readAsDataURL(file);
  };

  const analyzeImage = async () => {
    if (!image || !user) return;
    if (!assertGeminiConfigured()) return;
    const controller = beginRequest();
    setIsAnalyzing(true);
    setAnalysis(null);

    try {
      const mimeType = image.split(';')[0].split(':')[1];
      const base64Data = image.split(',')[1];
      const result = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: {
          parts: [
            {
              text: 'Analyze this image in detail. Structure the answer with clear headings and short paragraphs: 1. Scene summary. 2. Key objects. 3. Creative or developer insights.',
            },
            { inlineData: { data: base64Data, mimeType: mimeType } },
          ],
        },
        config: {
          abortSignal: controller.signal,
        },
      });

      if (controller.signal.aborted || !isMounted()) return;

      const textOutput = result.text || '';
      setAnalysis(textOutput);

      try {
        await addDoc(collection(db, 'users', user.uid, 'vision_usage'), {
          timestamp: serverTimestamp(),
          prompt: 'Analyze this image',
          outputSnippet: textOutput.slice(0, 100),
        });
      } catch (e) {
        handleFirestoreError(e, 'create', 'vision_usage');
      }
    } catch (error) {
      if (isAbortError(error)) return;
      handleAIError(error);
      if (isMounted()) {
        setAnalysis('Failed to analyze image. Ensure the image is valid and your API key is correct.');
      }
    } finally {
      if (isMounted()) setIsAnalyzing(false);
    }
  };

  return (
    <div className="page-shell">
      <div className="page-header flex-wrap">
        <div className="page-icon">
          <Camera className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl font-semibold text-ink">Vision</h2>
          <p className="text-sm text-muted">Upload an image for a Nexus AI analysis</p>
        </div>
      </div>

      <div className="mb-8 grid grid-cols-1 items-start gap-6 lg:mb-12 lg:grid-cols-2 lg:gap-8">
        <div className="order-1 space-y-4 sm:space-y-6">
          <div className="relative">
            <div
              onClick={() => !image && fileInputRef.current?.click()}
              className={cn(
                'group aspect-video',
                image ? 'dropzone dropzone-active cursor-default' : 'dropzone'
              )}
            >
              {image ? (
                <img src={image} alt="Preview" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                <div className="space-y-3 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-olive/10 text-olive">
                    <Upload className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-medium text-ink">Click to upload</p>
                    <p className="mt-1 text-sm text-muted">PNG, JPG, or WEBP under 10MB</p>
                  </div>
                </div>
              )}
              <input type="file" ref={fileInputRef} onChange={handleImageUpload} accept="image/*" className="hidden" />
            </div>

            {image ? (
              <div className="absolute right-3 top-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-olive/25 bg-paper px-2.5 py-1.5 text-xs font-semibold text-ink shadow-sm transition-colors hover:bg-cream"
                  title="Change image"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-olive" />
                  <span className="hidden sm:inline">Change</span>
                </button>
                <button
                  type="button"
                  onClick={clearImage}
                  className="inline-flex items-center justify-center rounded-lg border border-olive/25 bg-paper p-1.5 text-ink shadow-sm transition-colors hover:bg-cream"
                  title="Remove image"
                  aria-label="Remove image"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : null}
          </div>

          {isAnalyzing ? (
            <button
              type="button"
              onClick={abort}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-charcoal/30 bg-paper text-sm font-semibold text-ink transition-colors hover:bg-cream sm:h-12"
            >
              <Square className="h-4 w-4 fill-current" />
              Stop analysis
            </button>
          ) : (
            <button
              type="button"
              onClick={analyzeImage}
              disabled={!image}
              className="btn-olive flex h-11 w-full items-center justify-center gap-2 text-cream sm:h-12"
            >
              <span className="font-semibold text-cream">Run analysis</span>
            </button>
          )}
        </div>

        <div className="order-2 min-h-[280px] sm:min-h-[360px] lg:min-h-[400px]">
          <AnimatePresence mode="wait">
            {analysis ? (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className={cn(
                  'panel-olive custom-scrollbar relative h-full max-h-[520px] overflow-y-auto p-5 sm:max-h-[600px] sm:p-6',
                  isAnalyzing && 'typing-cursor'
                )}
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-olive/15 pb-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-olive">Analysis</p>
                  <CopyOutputButton text={analysis} />
                </div>
                <div className="markdown-body output-typed">
                  <ReactMarkdown
                    components={{
                      h1: ({ children }) => (
                        <h1 className="mb-3 mt-5 font-sans text-lg font-semibold text-ink sm:text-xl">{children}</h1>
                      ),
                      h2: ({ children }) => (
                        <h2 className="mb-2 mt-4 font-sans text-base font-semibold text-ink sm:text-lg">{children}</h2>
                      ),
                      h3: ({ children }) => (
                        <h3 className="mb-2 mt-3 font-sans text-sm font-semibold text-ink sm:text-base">{children}</h3>
                      ),
                      p: ({ children }) => <div className="mb-3 leading-relaxed last:mb-0">{children}</div>,
                      ul: ({ children }) => <ul className="mb-3 list-disc space-y-1.5 pl-5">{children}</ul>,
                      ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1.5 pl-5">{children}</ol>,
                      li: ({ children }) => <li className="pl-1">{children}</li>,
                      strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
                      code: ({ children }) => (
                        <code className="rounded border border-olive/20 bg-olive/10 px-1 py-0.5 text-olive">{children}</code>
                      ),
                    }}
                  >
                    {analysis}
                  </ReactMarkdown>
                </div>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="dropzone flex h-full min-h-[280px] flex-col items-center justify-center p-8 text-center sm:min-h-[360px]"
              >
                <ImageIcon className="mb-3 h-10 w-10 text-olive/50" />
                <h3 className="font-medium text-ink">No analysis yet</h3>
                <p className="mt-2 text-sm text-muted">Upload an image, then run analysis.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
