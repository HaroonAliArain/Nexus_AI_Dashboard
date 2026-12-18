import React, { useState } from 'react';
import {
  MessageSquare,
  Image as ImageIcon,
  Mic2,
  FileText,
  Code,
  Lightbulb,
  ChevronDown,
} from 'lucide-react';
import { NexusMark } from './brand/NexusMark';
import { cn } from '../lib/utils';

const faqs = [
  {
    q: 'What can Chat help me do?',
    a: 'Chat is for multi-turn Nexus AI conversations with files and voice notes. Threads stay under your account so you can continue where you left off.',
    icon: MessageSquare,
  },
  {
    q: 'How does Vision understand images?',
    a: 'Upload one photo and Vision returns a plain-language scene analysis. Use it when you need objects, context, or creative notes from a still.',
    icon: ImageIcon,
  },
  {
    q: 'When should I use Speech?',
    a: 'Speech turns your written script into a downloadable WAV clip. Pick a voice and tone when you need spoken drafts or short narrations.',
    icon: Mic2,
  },
  {
    q: 'What is Summarizer for?',
    a: 'Summarizer lives under Tools and condenses long text into clear bullets. Paste notes, articles, or transcripts when you need a shorter read.',
    icon: FileText,
  },
  {
    q: 'What can Code Gen build?',
    a: 'Code Gen drafts utilities and components from a short description. Ask for modern, documented snippets you can paste into a project.',
    icon: Code,
  },
  {
    q: 'How does Idea Brainstormer work?',
    a: 'Idea Brainstormer sparks numbered directions from a topic prompt. Use it when you want many starting points instead of one polished answer.',
    icon: Lightbulb,
  },
];

export function FeaturesView() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <div className="page-shell">
      <header className="panel-olive mb-8 flex flex-col gap-4 p-5 sm:mb-10 sm:flex-row sm:items-start sm:gap-5 sm:p-6 lg:p-8">
        <NexusMark size={40} />
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">About Nexus AI</h2>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">
            Nexus AI is a calm desk for focused AI work — six modules for chat, vision, speech, and
            tools, kept in one quiet workspace.
          </p>
        </div>
      </header>

      <section aria-labelledby="faq-heading">
        <h3 id="faq-heading" className="mb-4 font-display text-xl font-semibold text-ink">
          Module FAQs
        </h3>
        <ul className="overflow-hidden rounded-xl border border-olive/25 bg-paper">
          {faqs.map((item, index) => {
            const isOpen = open === index;
            return (
              <li key={item.q} className={cn(index > 0 && 'border-t border-olive/15')}>
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : index)}
                  className="flex w-full items-start gap-3 px-4 py-4 text-left transition-colors hover:bg-olive/[0.04] sm:gap-4 sm:px-5"
                  aria-expanded={isOpen}
                >
                  <span className="page-icon mt-0.5 h-9 w-9 shrink-0 sm:h-10 sm:w-10">
                    <item.icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-[15px] font-semibold text-ink sm:text-base">
                      {item.q}
                    </span>
                    {isOpen ? (
                      <span className="mt-2 block text-sm leading-relaxed text-muted">{item.a}</span>
                    ) : null}
                  </span>
                  <ChevronDown
                    className={cn(
                      'mt-1 h-4 w-4 shrink-0 text-olive transition-transform',
                      isOpen && 'rotate-180'
                    )}
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
