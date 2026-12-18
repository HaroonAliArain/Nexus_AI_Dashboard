import { ArrowRight, ArrowUpRight, AudioLines, Images, Layers, MessagesSquare } from 'lucide-react';
import { useState, useEffect } from 'react';
import { db, handleFirestoreError } from '../lib/firebase';
import { collection, getCountFromServer, query } from 'firebase/firestore';
import { useAuth } from './AuthProvider';
import {
  isOverviewCacheFresh,
  readOverviewCache,
  writeOverviewCache,
  type OverviewCounts,
} from '../lib/overviewCache';

interface OverviewProps {
  onNavigate: (view: string) => void;
}

const modules = [
  { id: 'chat', key: 'chat', title: 'Chat', action: 'Ask a question', icon: MessagesSquare, metric: 'Chat threads', color: '#516538' },
  { id: 'vision', key: 'vision', title: 'Vision', action: 'Analyze an image', icon: Images, metric: 'Image analyses', color: '#373831' },
  { id: 'speechGen', key: 'speech', title: 'Speech', action: 'Give text a voice', icon: AudioLines, metric: 'Speech clips', color: '#99A677' },
  { id: 'tools', key: 'tools', title: 'Tools', action: 'Write, code or plan', icon: Layers, metric: 'Tool runs', color: '#998D7C' },
] as const;

function UsageBreakdown({ counts }: { counts: OverviewCounts }) {
  const total = modules.reduce((sum, m) => sum + counts[m.key], 0);
  const peak = Math.max(...modules.map((m) => counts[m.key]), 0);
  // Soft ceiling with headroom — bars never read as “maxed / 100% used”
  const softCap = Math.max(20, Math.ceil(peak * 1.75));

  let cumulative = 0;
  const rows = modules.map((m) => {
    const value = counts[m.key];
    const share = total ? (value / total) * 100 : 0;
    const start = cumulative;
    cumulative += share;
    const fill = value <= 0 ? 0 : Math.min(88, (value / softCap) * 100);
    return { ...m, value, share, fill, segment: `${m.color} ${start}% ${cumulative}%` };
  });

  return (
    <div className="grid items-center gap-6 sm:grid-cols-[1fr_2.8fr] sm:gap-8">
      <div
        className="mx-auto grid size-32 place-items-center rounded-full bg-cream-deep p-3 lg:size-36"
        style={{ backgroundImage: total ? `conic-gradient(${rows.map((r) => r.segment).join(',')})` : undefined }}
      >
        <div className="flex size-full flex-col items-center justify-center rounded-full bg-paper">
          <span className={`font-display font-semibold tabular-nums ${total > 99999 ? 'text-lg' : 'text-3xl'}`}>
            {total.toLocaleString()}
          </span>
          <span className="text-xs text-muted">Total</span>
        </div>
      </div>
      <div className="sm:border-l sm:border-border/70 sm:pl-8">
        {!total && <p className="mb-3 text-sm text-muted">Your first chat or tool run will appear here.</p>}
        <ul className="space-y-4">
          {rows.map(({ key, color, metric, value, fill }) => (
            <li
              key={key}
              className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1.5 text-sm tabular-nums sm:grid-cols-[9rem_1fr_4rem]"
            >
              <span className="flex items-center gap-2 font-medium">
                <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
                {metric}
              </span>
              <span
                className="col-span-3 row-start-2 h-2 overflow-hidden rounded-full bg-cream sm:col-span-1 sm:row-auto"
                aria-hidden
              >
                <span
                  className="block h-full rounded-full transition-[width] duration-500"
                  style={{ backgroundColor: color, width: `${fill}%` }}
                />
              </span>
              <span className="text-right font-semibold">{value.toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function OverviewView({ onNavigate }: OverviewProps) {
  const { user } = useAuth();
  const [counts, setCounts] = useState<OverviewCounts | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!user) return;
    setFailed(false);
    if (import.meta.env.DEV && user.uid === 'ui-shot') {
      setCounts({ chat: 3, vision: 1, speech: 2, tools: 0 });
      return;
    }

    let cancelled = false;

    const cached = readOverviewCache(user.uid);
    setCounts(cached?.counts ?? null);

    const fetchCounts = async () => {
      try {
        const [chatSnapshot, visionSnapshot, speechSnapshot, toolsSnapshot] = await Promise.all([
          getCountFromServer(query(collection(db, 'users', user.uid, 'threads'))),
          getCountFromServer(query(collection(db, 'users', user.uid, 'vision_usage'))),
          getCountFromServer(query(collection(db, 'users', user.uid, 'speech_usage'))),
          getCountFromServer(query(collection(db, 'users', user.uid, 'tools_usage'))),
        ]);

        const next: OverviewCounts = {
          chat: chatSnapshot.data().count,
          vision: visionSnapshot.data().count,
          speech: speechSnapshot.data().count,
          tools: toolsSnapshot.data().count,
        };

        if (cancelled) return;
        writeOverviewCache(user.uid, next);
        setCounts(next);
      } catch (error) {
        if (cancelled) return;
        setFailed(true);
        handleFirestoreError(error, 'list', 'overview counts');
      }
    };

    if (cached && isOverviewCacheFresh(cached.ageMs)) {
      const t = window.setTimeout(fetchCounts, 400);
      return () => {
        cancelled = true;
        window.clearTimeout(t);
      };
    }

    fetchCounts();
    return () => {
      cancelled = true;
    };
  }, [user, retry]);

  return (
    <div className="h-full overflow-y-auto custom-scrollbar">
      <div className="mx-auto w-full max-w-[1400px] space-y-7 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        <section className="grid items-center overflow-hidden rounded-2xl bg-[#303C2A] text-cream md:min-h-[340px] md:grid-cols-[46%_54%] lg:min-h-[380px] lg:grid-cols-[42%_58%]">
          <div className="bg-[radial-gradient(ellipse_at_top_left,#56683A_0%,transparent_65%)] px-6 pt-9 md:flex md:h-full md:flex-col md:justify-center md:py-10 md:pr-0 md:pl-8 xl:pl-12">
            <h2 className="text-[2rem] font-semibold leading-[1.08] tracking-tight text-[#FFF8EC] sm:text-4xl xl:text-[clamp(2.5rem,3.4vw,3.25rem)]">
              Six AI tools.<br />One workspace.
            </h2>
            <p className="mt-4 max-w-[28rem] text-sm leading-relaxed text-[#E8DFD0]/90 xl:mt-5 xl:text-base">
              Ask questions, analyze images, turn text into speech, write code, summarize notes, and brainstorm ideas.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 xl:mt-8">
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#F3EBDD] px-4 text-sm font-semibold text-ink transition-colors hover:bg-[#FFF8EC] focus-visible:outline-2 focus-visible:outline-offset-4 xl:min-h-12 xl:px-5"
              >
                Open Chat <ArrowRight className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tools')}
                className="min-h-11 cursor-pointer rounded-lg border border-[#E8DFD0]/50 px-4 text-sm font-semibold text-[#FFF8EC] transition-colors hover:bg-[#F3EBDD]/12 focus-visible:outline-2 focus-visible:outline-offset-4 xl:min-h-12 xl:px-5"
              >
                Explore Tools
              </button>
            </div>
          </div>
          <img
            src="/nexus-hub.webp?v=hub3"
            width="1468"
            height="1116"
            decoding="async"
            className="mx-auto h-auto w-full max-w-[680px] md:mr-0"
            alt="Chat, Vision, Speech, Summarizer, Code Gen and Idea Brainstormer connected to a central neural sphere"
          />
        </section>

        <section aria-labelledby="shortcut-heading">
          <h3 id="shortcut-heading" className="mb-3 text-xl font-semibold">Shortcuts</h3>
          <div className="grid divide-y divide-border border-y border-border sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
            {modules.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onNavigate(m.id)}
                className="group flex cursor-pointer items-center gap-3 py-4 text-left transition-colors hover:bg-paper/60 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-olive sm:px-4"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-olive/10 text-olive transition-colors group-hover:bg-olive group-hover:text-paper group-focus-visible:bg-olive group-focus-visible:text-paper">
                  <m.icon className="size-5" strokeWidth={1.75} aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold">{m.title}</span>
                  <span className="block text-[13px] text-muted">{m.action}</span>
                </span>
                <ArrowUpRight className="ml-auto size-4 shrink-0 text-muted group-hover:text-ink motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5" aria-hidden />
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="usage-heading" className="rounded-2xl border border-border/80 bg-paper px-5 py-5 sm:px-7">
          <div className="mb-4 flex items-baseline justify-between">
            <h3 id="usage-heading" className="text-xl font-semibold">Usage</h3>
            <span className="text-xs font-medium text-muted">All time</span>
          </div>
          {failed && (
            <p role="status" className="mb-4 text-sm text-muted">
              {counts ? 'Showing the last saved counts.' : 'Usage is unavailable right now.'}{' '}
              <button type="button" className="cursor-pointer font-semibold text-ink underline" onClick={() => setRetry(n => n + 1)}>
                Try again
              </button>
            </p>
          )}
          {counts ? <UsageBreakdown counts={counts} /> : !failed && (
            <div className="skeleton h-36" role="status"><span className="sr-only">Loading usage…</span></div>
          )}
        </section>
      </div>
    </div>
  );
}
