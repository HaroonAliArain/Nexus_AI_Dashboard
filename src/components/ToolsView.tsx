import { GoogleGenAI } from '@google/genai';
import { Code, FileText, Lightbulb, Play, Square } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';
import React, { useState } from 'react';
import { cn } from '../lib/utils';

import { useAuth } from './AuthProvider';
import { db, handleFirestoreError } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { assertGeminiConfigured, handleAIError } from '../lib/aiUtils';
import { getGeminiApiKey } from '../lib/env';
import { isAbortError, useAbortableRequest } from '../lib/abortUtils';
import { CopyOutputButton } from './CopyOutputButton';

const ai = new GoogleGenAI({ apiKey: getGeminiApiKey() });

type ToolType = 'summarize' | 'code' | 'ideas';

const emptyByTool: Record<ToolType, string> = {
  summarize: '',
  code: '',
  ideas: '',
};

export function ToolsView() {
  const { user } = useAuth();
  const { begin: beginRequest, abort, isMounted } = useAbortableRequest();
  const [drafts, setDrafts] = useState<Record<ToolType, string>>(emptyByTool);
  const [outputs, setOutputs] = useState<Record<ToolType, string>>(emptyByTool);
  const [loadingTool, setLoadingTool] = useState<ToolType | null>(null);
  const [activeTool, setActiveTool] = useState<ToolType>('summarize');

  const input = drafts[activeTool];
  const output = outputs[activeTool];
  const isLoading = loadingTool === activeTool;

  const runTool = async () => {
    if (!input.trim() || !user) return;
    if (!assertGeminiConfigured()) return;

    const tool = activeTool;
    const promptInput = drafts[tool];
    const controller = beginRequest();
    setLoadingTool(tool);
    setOutputs((prev) => ({ ...prev, [tool]: '' }));

    try {
      let prompt = '';
      if (tool === 'summarize') {
        prompt = `Summarize the following text into clear, structured bullet points with short headings where helpful:\n\n${promptInput}`;
      } else if (tool === 'code') {
        prompt = `Generate high-quality, documented code for the following request. Use modern best practices and structure the response with a short intro, then a fenced code block:\n\n${promptInput}`;
      } else if (tool === 'ideas') {
        prompt = `Brainstorm at least 10 creative ideas. Number them and keep each idea to one or two clear sentences:\n\n${promptInput}`;
      }

      const result = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: { parts: [{ text: prompt }] },
        config: {
          abortSignal: controller.signal,
        },
      });

      if (controller.signal.aborted || !isMounted()) return;

      const textOutput = result.text || '';
      setOutputs((prev) => ({ ...prev, [tool]: textOutput }));

      try {
        await addDoc(collection(db, 'users', user.uid, 'tools_usage'), {
          timestamp: serverTimestamp(),
          toolType: tool,
          inputSnippet: promptInput.slice(0, 100),
        });
      } catch (e) {
        handleFirestoreError(e, 'create', 'tools_usage');
      }
    } catch (e) {
      if (isAbortError(e)) return;
      handleAIError(e);
      if (isMounted()) {
        setOutputs((prev) => ({
          ...prev,
          [tool]: 'An error occurred while running the AI tool.',
        }));
      }
    } finally {
      if (isMounted()) {
        setLoadingTool((current) => (current === tool ? null : current));
      }
    }
  };

  const tools = [
    { id: 'summarize' as const, label: 'Summarize', icon: FileText, hint: 'Condense long text' },
    { id: 'code' as const, label: 'Code Gen', icon: Code, hint: 'Build a snippet' },
    { id: 'ideas' as const, label: 'Brainstorm', icon: Lightbulb, hint: 'Spark ideas' },
  ];

  return (
    <div className="page-shell">
      <div className="page-header flex-wrap">
        <div className="page-icon">
          <Play className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl font-semibold text-ink">Tools</h2>
          <p className="text-sm text-muted">Summarize, generate code, or brainstorm with Nexus AI</p>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-2 sm:mb-8 sm:grid-cols-3">
        {tools.map((tool) => (
          <button
            key={tool.id}
            type="button"
            onClick={() => setActiveTool(tool.id)}
            className={cn(
              'flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition-colors',
              activeTool === tool.id
                ? 'border-olive bg-olive text-cream'
                : 'border-border bg-paper text-ink hover:border-olive/40 hover:bg-olive/5'
            )}
          >
            <tool.icon
              className={cn('mt-0.5 h-4 w-4 shrink-0', activeTool === tool.id ? 'text-cream' : 'text-olive')}
            />
            <span>
              <span
                className={cn(
                  'block text-sm font-semibold',
                  activeTool === tool.id ? 'text-cream' : 'text-ink'
                )}
              >
                {tool.label}
              </span>
              <span
                className={cn(
                  'mt-0.5 block text-xs',
                  activeTool === tool.id ? 'text-cream/80' : 'text-muted'
                )}
              >
                {tool.hint}
              </span>
            </span>
          </button>
        ))}
      </div>

      <div className="mb-10 grid grid-cols-1 items-stretch gap-5 lg:mb-12 lg:grid-cols-2 lg:gap-8">
        <div className="order-1 flex flex-col gap-4">
          <textarea
            value={input}
            onChange={(e) =>
              setDrafts((prev) => ({
                ...prev,
                [activeTool]: e.target.value,
              }))
            }
            placeholder={
              activeTool === 'summarize'
                ? 'Paste long text to summarize…'
                : activeTool === 'code'
                  ? 'Describe the utility or component you want to build…'
                  : 'What topic are we brainstorming for?'
            }
            className="min-h-[220px] flex-1 resize-none rounded-xl border border-olive/30 bg-cream px-4 py-3 text-sm text-ink outline-none placeholder:text-muted focus:border-olive focus:ring-2 focus:ring-olive/20 sm:min-h-[280px] lg:min-h-[360px]"
          />
          {isLoading ? (
            <button
              type="button"
              onClick={abort}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-charcoal/30 bg-paper text-sm font-semibold text-ink transition-colors hover:bg-cream sm:h-12"
            >
              <Square className="h-4 w-4 fill-current" />
              Stop tool
            </button>
          ) : (
            <button
              type="button"
              onClick={runTool}
              disabled={!input.trim()}
              className="btn-olive flex h-11 w-full items-center justify-center gap-2 text-cream sm:h-12"
            >
              <Play className="h-4 w-4 text-cream" />
              <span className="font-semibold text-cream">
                Run {tools.find((t) => t.id === activeTool)?.label}
              </span>
            </button>
          )}
        </div>

        <div className="order-2 relative min-h-[260px] overflow-hidden rounded-xl border border-olive/30 bg-[linear-gradient(165deg,#FFFCF7_0%,#F3EBDD_100%)] sm:min-h-[320px] lg:min-h-[420px]">
          <AnimatePresence mode="wait">
            {output ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                key={activeTool + '-' + output.length}
                className={cn(
                  'custom-scrollbar relative h-full max-h-[420px] overflow-y-auto p-5 sm:p-6 lg:max-h-[520px]',
                  isLoading && 'typing-cursor'
                )}
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-olive/15 pb-3">
                  <span className="text-xs font-semibold uppercase tracking-[0.14em] text-olive">Output</span>
                  <CopyOutputButton text={output} />
                </div>
                <div className="markdown-body output-typed">
                  <ReactMarkdown
                    components={{
                      h1: ({ children }) => (
                        <h1 className="mb-3 mt-4 font-sans text-lg font-semibold text-ink">{children}</h1>
                      ),
                      h2: ({ children }) => (
                        <h2 className="mb-2 mt-4 font-sans text-base font-semibold text-ink">{children}</h2>
                      ),
                      h3: ({ children }) => (
                        <h3 className="mb-2 mt-3 font-sans text-sm font-semibold text-ink">{children}</h3>
                      ),
                      p: ({ children }) => <div className="mb-3 leading-relaxed last:mb-0">{children}</div>,
                      ul: ({ children }) => <ul className="mb-3 list-disc space-y-1.5 pl-5">{children}</ul>,
                      ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1.5 pl-5">{children}</ol>,
                      li: ({ children }) => <li className="pl-1">{children}</li>,
                      strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
                      code(props) {
                        const { children, className, ...rest } = props;
                        const block = className?.includes('language-');
                        if (block) {
                          return (
                            <pre className="my-3 overflow-x-auto rounded-lg border border-olive/25 bg-charcoal p-3 text-cream/90">
                              <code className={cn('font-mono text-[12px]', className)} {...rest}>
                                {children}
                              </code>
                            </pre>
                          );
                        }
                        return (
                          <code
                            className="rounded border border-olive/20 bg-olive/10 px-1.5 py-0.5 text-olive"
                            {...rest}
                          >
                            {children}
                          </code>
                        );
                      },
                    }}
                  >
                    {output}
                  </ReactMarkdown>
                </div>
              </motion.div>
            ) : (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center p-8 text-center sm:min-h-[320px] lg:min-h-[420px]">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-olive/10 text-olive">
                  <Play className="h-5 w-5" />
                </div>
                <p className="font-medium text-ink">No output yet</p>
                <p className="mt-2 max-w-xs text-sm text-muted">
                  Pick a tool, enter a prompt, and run it. Each tool keeps its own draft and result.
                </p>
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
