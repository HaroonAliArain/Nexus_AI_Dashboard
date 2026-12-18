import { GoogleGenAI } from "@google/genai";
import ReactMarkdown from 'react-markdown';
import {
  MessageCircle,
  Send,
  User,
  Bot,
  Loader2,
  Plus,
  History,
  Copy,
  Check,
  Mic,
  Paperclip,
  X,
  FileText,
  Square,
  Trash2,
  Eraser,
  Menu,
  MoreHorizontal,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { cn } from '../lib/utils';
import { useAuth } from './AuthProvider';
import { db, handleFirestoreError } from '../lib/firebase';
import {
  collection,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
  setDoc,
  doc,
  getDocs,
  limit,
  writeBatch,
} from 'firebase/firestore';

import { assertGeminiConfigured, handleAIError } from '../lib/aiUtils';
import { getGeminiApiKey } from '../lib/env';
import { isAbortError, useAbortableRequest } from '../lib/abortUtils';
import { toast } from 'sonner';
import { CopyOutputButton } from './CopyOutputButton';
import { AppDialog } from './AppDialog';

const ai = new GoogleGenAI({ apiKey: getGeminiApiKey() });

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface Thread {
  id: string;
  title: string;
  updatedAt: any;
}

interface Attachment {
  data: string; // base64
  mimeType: string;
  name: string;
}

const CodeBlock = ({ children, className }: { children: any, className?: string }) => {
  const [copied, setCopied] = useState(false);
  const match = /language-(\w+)/.exec(className || '');
  const codeString = String(children).replace(/\n$/, '');

  const copyToClipboard = useCallback(() => {
    navigator.clipboard.writeText(codeString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [codeString]);

  return (
    <div className="group/code my-4 overflow-hidden rounded-lg border border-olive/25 bg-charcoal">
      <div className="flex items-center justify-between border-b border-olive/20 bg-olive/15 px-4 py-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-cream/70">
          {match ? match[1] : 'code'}
        </span>
        <button
          type="button"
          onClick={copyToClipboard}
          className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-cream/60 transition-colors hover:text-cream"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-olive-soft" />
              <span className="text-olive-soft">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-5 custom-scrollbar">
        <code className={cn('font-mono text-[13px] leading-relaxed text-cream/85', className)}>
          {children}
        </code>
      </pre>
    </div>
  );
};

export function ChatView() {
  const { user } = useAuth();
  const { begin: beginRequest, abort: abortRequest, isMounted } = useAbortableRequest();
  const [messages, setMessages] = useState<Message[]>([]);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [currentThreadId, setCurrentThreadId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch user threads
  useEffect(() => {
    if (!user) return;
    const threadsRef = collection(db, 'users', user.uid, 'threads');
    const q = query(threadsRef, orderBy('updatedAt', 'desc'), limit(10));
    
    return onSnapshot(
      q,
      (snapshot) => {
        const threadData = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as Thread[];
        setThreads(threadData);

        if (!currentThreadId && threadData.length > 0) {
          setCurrentThreadId(threadData[0].id);
        }
      },
      (error) => handleFirestoreError(error, 'list', 'threads')
    );
  }, [user, currentThreadId]);

  // Sync messages with current thread
  useEffect(() => {
    if (!user || !currentThreadId) {
      setMessages([]);
      return;
    }

    const messagesRef = collection(db, 'users', user.uid, 'threads', currentThreadId, 'messages');
    const q = query(messagesRef, orderBy('createdAt', 'asc'));

    return onSnapshot(
      q,
      (snapshot) => {
        const msgData = snapshot.docs.map((d) => ({
          role: d.data().role === 'model' ? 'assistant' : 'user',
          content: d.data().content,
        })) as Message[];
        setMessages(msgData);
      },
      (error) => handleFirestoreError(error, 'list', `threads/${currentThreadId}/messages`)
    );
  }, [user, currentThreadId]);

  const [streamingContent, setStreamingContent] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  // Synchronize scroll on streaming updates
  useEffect(() => {
    if (scrollRef.current && (streamingContent || messages)) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, streamingContent]);

  const [threadsOpen, setThreadsOpen] = useState(false);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ id: string; title: string } | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);

  const startNewChat = async () => {
    if (!user) return;
    try {
      const threadsRef = collection(db, 'users', user.uid, 'threads');
      const newThread = await addDoc(threadsRef, {
        title: 'New Conversation',
        userId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCurrentThreadId(newThread.id);
      setMessages([]);
      setThreadsOpen(false);
      toast.success('New chat started');
    } catch (e) {
      handleFirestoreError(e, 'create', 'threads');
    }
  };

  const clearCurrentMessages = async () => {
    if (!user || !currentThreadId) return;
    try {
      const messagesRef = collection(db, 'users', user.uid, 'threads', currentThreadId, 'messages');
      const snap = await getDocs(messagesRef);
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      setMessages([]);
      toast.success('Conversation cleared');
    } catch (e) {
      handleFirestoreError(e, 'delete', `threads/${currentThreadId}/messages`);
    }
  };

  const deleteThread = async (threadId: string) => {
    if (!user) return;
    try {
      const messagesRef = collection(db, 'users', user.uid, 'threads', threadId, 'messages');
      const snap = await getDocs(messagesRef);
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      batch.delete(doc(db, 'users', user.uid, 'threads', threadId));
      await batch.commit();
      if (currentThreadId === threadId) {
        setCurrentThreadId(null);
        setMessages([]);
      }
      setMenuOpenId(null);
      toast.success('Chat deleted');
    } catch (e) {
      handleFirestoreError(e, 'delete', `threads/${threadId}`);
    }
  };

  const openRenameDialog = (threadId: string) => {
    const current = threads.find((t) => t.id === threadId);
    setRenameTarget({ id: threadId, title: current?.title || 'Chat' });
    setRenameValue(current?.title || 'Chat');
    setMenuOpenId(null);
  };

  const openDeleteDialog = (threadId: string) => {
    const current = threads.find((t) => t.id === threadId);
    setDeleteTarget({ id: threadId, title: current?.title || 'Chat' });
    setMenuOpenId(null);
  };

  const confirmRename = async () => {
    if (!user || !renameTarget || !renameValue.trim()) return;
    setDialogBusy(true);
    try {
      await setDoc(
        doc(db, 'users', user.uid, 'threads', renameTarget.id),
        { title: renameValue.trim(), updatedAt: serverTimestamp() },
        { merge: true }
      );
      toast.success('Chat renamed');
      setRenameTarget(null);
    } catch (e) {
      handleFirestoreError(e, 'update', `threads/${renameTarget.id}`);
    } finally {
      setDialogBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDialogBusy(true);
    try {
      await deleteThread(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDialogBusy(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach((file) => {
      if (file.size > 15 * 1024 * 1024) {
        toast.error('File too large', {
          description: `${file.name} exceeds 15MB. Choose a smaller file.`,
        });
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result;
        if (typeof result !== 'string' || !result.includes(',')) {
          toast.error('Could not read file', { description: file.name });
          return;
        }
        const base64 = result.split(',')[1];
        setAttachments((prev) => [
          ...prev,
          {
            data: base64,
            mimeType: file.type || 'application/octet-stream',
            name: file.name,
          },
        ]);
      };
      reader.onerror = () => {
        toast.error('Upload failed', { description: `Could not read ${file.name}.` });
      };
      reader.readAsDataURL(file);
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = (event) => {
          const base64 = (event.target?.result as string).split(',')[1];
          setAttachments(prev => [...prev, {
            data: base64,
            mimeType: 'audio/webm',
            name: 'Voice Memo'
          }]);
        };
        reader.readAsDataURL(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error('Microphone access denied:', err);
      toast.error('Microphone blocked', {
        description: 'Allow microphone access in the browser, then try again.',
        duration: 8000,
      });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleSend = async () => {
    if ((!input.trim() && attachments.length === 0) || isLoading || isGenerating || !user) return;
    if (!assertGeminiConfigured()) return;

    let activeThreadId = currentThreadId;
    if (!activeThreadId) {
      // Create a thread if none exists
      try {
        const threadsRef = collection(db, 'users', user.uid, 'threads');
        const titleText = input.trim() ? input.slice(0, 30) : (attachments[0]?.name || 'New Attachment Chat');
        const newThread = await addDoc(threadsRef, {
          title: titleText + '...',
          userId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        activeThreadId = newThread.id;
        setCurrentThreadId(activeThreadId);
      } catch (e) {
        handleFirestoreError(e, 'create', 'threads');
      }
    }

    if (!activeThreadId) return;

    const userMessage = input.trim();
    const currentAttachments = [...attachments];
    setInput('');
    setAttachments([]);
    setIsLoading(true);
    const controller = beginRequest();

    try {
      const messagesRef = collection(db, 'users', user.uid, 'threads', activeThreadId, 'messages');
      const threadRef = doc(db, 'users', user.uid, 'threads', activeThreadId);

      // Display text with attachment info if needed
      const displayContent = userMessage + (currentAttachments.length > 0 ? `\n\n[Analysing ${currentAttachments.length} file(s)]` : '');

      // 1. Save User Message
      await addDoc(messagesRef, {
        role: 'user',
        content: displayContent,
        createdAt: serverTimestamp()
      });

      if (controller.signal.aborted || !isMounted()) return;

      // 2. Setup AI Request
      const history = messages.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.content }]
      }));

      // Prepare parts including attachments
      const parts: any[] = [];
      if (userMessage) parts.push({ text: userMessage });
      currentAttachments.forEach(att => {
        parts.push({
          inlineData: {
            data: att.data,
            mimeType: att.mimeType
          }
        });
      });

      if (isMounted()) {
        setIsLoading(false);
        setIsGenerating(true);
      }

      const responseStream = await ai.models.generateContentStream({
        model: "gemini-3-flash-preview",
        contents: [
          ...history,
          { role: 'user', parts: parts }
        ],
        config: {
          abortSignal: controller.signal,
        },
      });

      let fullResponse = '';
      for await (const chunk of responseStream) {
        if (controller.signal.aborted || !isMounted()) return;
        const textChunk = chunk.text;
        if (textChunk) {
          fullResponse += textChunk;
          if (isMounted()) setStreamingContent(fullResponse);
        }
      }

      if (controller.signal.aborted || !isMounted()) return;

      // One reply only: clear stream, then persist (snapshot will hold the final message)
      setStreamingContent('');
      setIsGenerating(false);

      if (fullResponse) {
        await addDoc(messagesRef, {
          role: 'model',
          content: fullResponse,
          createdAt: serverTimestamp(),
        });

        await setDoc(
          threadRef,
          {
            lastMessage: fullResponse.slice(0, 100),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
    } catch (error) {
      if (!isAbortError(error)) handleAIError(error);
    } finally {
      if (isMounted()) {
        setIsLoading(false);
        setIsGenerating(false);
        setStreamingContent('');
      }
    }
  };

  const mdComponents = {
    code(props: { children?: React.ReactNode; className?: string }) {
      const { children, className } = props;
      const isInline = !className?.includes('language-');
      if (isInline) {
        return (
          <code className="rounded-md border border-olive/20 bg-olive/10 px-1.5 py-0.5 font-mono text-[13px] text-olive">
            {children}
          </code>
        );
      }
      return <CodeBlock className={className}>{children}</CodeBlock>;
    },
    h1: ({ children }: { children?: React.ReactNode }) => (
      <h1 className="mb-4 mt-6 text-2xl font-semibold tracking-tight text-ink">{children}</h1>
    ),
    h2: ({ children }: { children?: React.ReactNode }) => (
      <h2 className="mb-3 mt-5 text-xl font-semibold tracking-tight text-ink">{children}</h2>
    ),
    h3: ({ children }: { children?: React.ReactNode }) => (
      <h3 className="mb-2 mt-4 text-lg font-semibold tracking-tight text-ink">{children}</h3>
    ),
    p: ({ children }: { children?: React.ReactNode }) => (
      <div className="mb-4 text-sm leading-relaxed text-ink/80 last:mb-0 sm:text-base">{children}</div>
    ),
    ul: ({ children }: { children?: React.ReactNode }) => (
      <ul className="mb-4 list-disc space-y-2 pl-5 text-ink/80">{children}</ul>
    ),
    ol: ({ children }: { children?: React.ReactNode }) => (
      <ol className="mb-4 list-decimal space-y-2 pl-5 text-ink/80">{children}</ol>
    ),
    li: ({ children }: { children?: React.ReactNode }) => <li className="pl-1">{children}</li>,
    strong: ({ children }: { children?: React.ReactNode }) => (
      <strong className="font-semibold text-ink">{children}</strong>
    ),
    hr: () => <hr className="my-8 border-border" />,
  };

  const ThreadList = (
    <>
      <button type="button" onClick={startNewChat} className="btn-olive mb-4 w-full text-sm">
        <Plus className="h-4 w-4" /> New chat
      </button>
      <div className="custom-scrollbar flex-1 space-y-1 overflow-y-auto pr-1">
        <div className="mb-2 flex items-center gap-2 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-olive">
          <History className="h-3 w-3" /> Recent
        </div>
        {threads.map((t) => (
          <div key={t.id} className="group relative">
            <button
              type="button"
              onClick={() => {
                setCurrentThreadId(t.id);
                setThreadsOpen(false);
                setMenuOpenId(null);
              }}
              className={cn(
                'w-full truncate rounded-lg py-2.5 pl-3 pr-9 text-left text-sm transition-colors',
                currentThreadId === t.id
                  ? 'bg-olive text-cream'
                  : 'text-muted hover:bg-olive/10 hover:text-ink'
              )}
            >
              {t.title}
            </button>
            <button
              type="button"
              aria-label="Chat options"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpenId(menuOpenId === t.id ? null : t.id);
              }}
              className={cn(
                'absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-1.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100',
                currentThreadId === t.id ? 'text-cream/80 hover:bg-cream/15' : 'text-muted hover:bg-olive/10 hover:text-ink'
              )}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {menuOpenId === t.id && (
              <div className="absolute right-0 top-full z-20 mt-1 w-40 overflow-hidden rounded-lg border border-border bg-paper py-1 shadow-md">
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left text-sm text-ink hover:bg-olive/10"
                  onClick={() => openRenameDialog(t.id)}
                >
                  Rename
                </button>
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left text-sm text-ink hover:bg-olive/10"
                  onClick={() => openDeleteDialog(t.id)}
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );

  return (
    <div className="mx-auto flex h-full w-full max-w-[1400px] flex-col gap-4 px-4 py-4 sm:gap-5 sm:px-6 sm:py-6 lg:flex-row lg:gap-6 lg:px-8 lg:pb-10">
      {threadsOpen ? (
        <button
          type="button"
          aria-label="Close chats"
          className="fixed inset-0 z-40 bg-ink/40 lg:hidden"
          onClick={() => setThreadsOpen(false)}
        />
      ) : null}

      <aside
        className={cn(
          'panel-olive fixed inset-y-0 left-0 z-50 flex w-[min(280px,85vw)] flex-col p-3 transition-transform lg:relative lg:inset-auto lg:z-auto lg:h-full lg:w-60 lg:translate-x-0',
          threadsOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        <div className="mb-2 flex items-center justify-between lg:hidden">
          <p className="text-sm font-semibold text-ink">Chats</p>
          <button type="button" className="btn-ghost p-1.5" onClick={() => setThreadsOpen(false)} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        {ThreadList}
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="mb-3 flex flex-wrap items-center gap-3 sm:mb-4">
          <button
            type="button"
            className="btn-ghost -ml-1 p-2 lg:hidden"
            onClick={() => setThreadsOpen(true)}
            aria-label="Open chats"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="page-icon h-10 w-10 rounded-xl sm:h-12 sm:w-12">
            <MessageCircle className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-semibold text-ink sm:text-2xl">Chat</h2>
            <p className="truncate text-sm text-muted">Threaded Nexus AI conversations with files and voice</p>
          </div>
          <button
            type="button"
            onClick={clearCurrentMessages}
            disabled={!currentThreadId || messages.length === 0}
            className="btn-ghost gap-1.5 text-sm disabled:opacity-40"
            title="Clear messages"
          >
            <Eraser className="h-4 w-4" />
            <span className="hidden sm:inline">Clear</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (currentThreadId) openDeleteDialog(currentThreadId);
            }}
            disabled={!currentThreadId}
            className="btn-ghost gap-1.5 text-sm text-charcoal disabled:opacity-40"
            title="Delete chat"
          >
            <Trash2 className="h-4 w-4" />
            <span className="hidden sm:inline">Delete</span>
          </button>
        </div>

        <div className="chat-shell">
          <div ref={scrollRef} className="custom-scrollbar flex-1 space-y-5 overflow-y-auto px-3 py-4 sm:px-5 sm:py-5">
            {messages.length === 0 && !streamingContent && !isLoading && (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center p-6 text-center sm:min-h-[280px]">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-olive/10 text-olive">
                  <MessageCircle className="h-7 w-7" />
                </div>
                <h3 className="font-semibold text-ink">Start a new conversation</h3>
                <p className="mt-2 max-w-xs text-sm text-muted">
                  Ask a question, attach a file, or hold the mic to speak.
                </p>
              </div>
            )}

            <AnimatePresence initial={false}>
              {messages.map((msg, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn('flex gap-2.5 sm:gap-3', msg.role === 'user' && 'flex-row-reverse')}
                >
                  <div
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                      msg.role === 'user' ? 'bg-olive text-cream' : 'border border-olive/20 bg-cream text-olive'
                    )}
                  >
                    {msg.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                  </div>
                  <div
                    className={cn(
                      'group/msg relative max-w-[min(100%,36rem)] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed sm:px-4 sm:py-3',
                      msg.role === 'user'
                        ? 'rounded-tr-sm bg-olive text-cream'
                        : 'output-typed rounded-tl-sm border border-olive/20 bg-cream pr-11 text-ink sm:pr-12'
                    )}
                  >
                    {msg.role === 'user' ? (
                      <div className="whitespace-pre-wrap text-cream">{msg.content}</div>
                    ) : (
                      <>
                        <div className="absolute right-2 top-2">
                          <CopyOutputButton text={msg.content} />
                        </div>
                        <div className="markdown-body output-typed">
                          <ReactMarkdown components={mdComponents}>{msg.content}</ReactMarkdown>
                        </div>
                      </>
                    )}
                  </div>
                </motion.div>
              ))}

              {isGenerating && streamingContent ? (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-olive/20 bg-cream text-olive">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div className="output-typed typing-cursor max-w-[min(100%,36rem)] rounded-2xl rounded-tl-sm border border-olive/20 bg-cream px-4 py-3">
                    <div className="markdown-body output-typed">
                      <ReactMarkdown components={mdComponents}>{streamingContent}</ReactMarkdown>
                    </div>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>

            {isLoading && !isGenerating ? (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-olive/20 bg-cream text-olive">
                  <Bot className="h-4 w-4" />
                </div>
                <div className="rounded-2xl rounded-tl-sm border border-olive/20 bg-cream px-4 py-3">
                  <Loader2 className="h-5 w-5 animate-spin text-olive" />
                </div>
              </motion.div>
            ) : null}
          </div>

          <div className="border-t border-olive/20 bg-paper px-3 py-3 sm:px-4 sm:py-4">
            {attachments.length > 0 && (
              <div className="mb-3 flex flex-wrap gap-2">
                {attachments.map((att, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 rounded-lg border border-olive/20 bg-cream px-3 py-1.5 text-xs text-ink"
                  >
                    {att.mimeType.startsWith('audio/') ? (
                      <Mic className="h-3 w-3 text-olive" />
                    ) : (
                      <FileText className="h-3 w-3 text-olive" />
                    )}
                    <span className="max-w-[100px] truncate">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => removeAttachment(i)}
                      className="p-0.5 text-muted transition-colors hover:text-ink"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="relative">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder={isRecording ? 'Recording…' : 'Ask Nexus AI, attach a file, or hold to speak…'}
                disabled={isRecording}
                className="w-full rounded-xl border border-olive/30 bg-cream px-4 py-3 pr-[7.5rem] text-sm text-ink outline-none placeholder:text-muted focus:border-olive focus:ring-2 focus:ring-olive/20 disabled:opacity-50 sm:pr-36"
              />
              <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5 sm:gap-1">
                <input type="file" ref={fileInputRef} onChange={handleFileUpload} multiple className="hidden" />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-lg p-2 text-muted transition-colors hover:bg-olive/10 hover:text-olive sm:p-2.5"
                  title="Attach files"
                >
                  <Paperclip className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onMouseDown={startRecording}
                  onMouseUp={stopRecording}
                  onMouseLeave={stopRecording}
                  className={cn(
                    'rounded-lg p-2 transition-colors sm:p-2.5',
                    isRecording
                      ? 'animate-pulse bg-charcoal/10 text-charcoal'
                      : 'text-muted hover:bg-olive/10 hover:text-olive'
                  )}
                  title="Hold to record"
                >
                  {isRecording ? <Square className="h-5 w-5 fill-current" /> : <Mic className="h-5 w-5" />}
                </button>
                {isLoading || isGenerating ? (
                  <button
                    type="button"
                    onClick={abortRequest}
                    className="rounded-lg bg-charcoal p-2 text-cream transition-colors hover:bg-ink sm:p-2.5"
                    title="Stop response"
                  >
                    <Square className="h-5 w-5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSend}
                    disabled={(!input.trim() && attachments.length === 0) || isRecording}
                    className="rounded-lg bg-olive p-2 text-cream transition-colors hover:bg-olive-soft disabled:opacity-50 sm:p-2.5"
                  >
                    <Send className="h-5 w-5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <AppDialog
        open={Boolean(renameTarget)}
        title="Rename chat"
        description="Choose a short title for this conversation."
        onClose={() => {
          if (!dialogBusy) setRenameTarget(null);
        }}
      >
        <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.12em] text-muted">
          Title
        </label>
        <input
          type="text"
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void confirmRename();
            }
          }}
          className="field-input mb-5"
          maxLength={80}
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="btn-ghost"
            disabled={dialogBusy}
            onClick={() => setRenameTarget(null)}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-olive"
            disabled={dialogBusy || !renameValue.trim()}
            onClick={() => void confirmRename()}
          >
            {dialogBusy ? 'Saving…' : 'Save name'}
          </button>
        </div>
      </AppDialog>

      <AppDialog
        open={Boolean(deleteTarget)}
        title="Delete chat"
        description={
          deleteTarget
            ? `“${deleteTarget.title}” and its messages will be removed permanently.`
            : undefined
        }
        onClose={() => {
          if (!dialogBusy) setDeleteTarget(null);
        }}
      >
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="btn-ghost"
            disabled={dialogBusy}
            onClick={() => setDeleteTarget(null)}
          >
            Cancel
          </button>
          <button
            type="button"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-charcoal px-4 py-2.5 text-sm font-semibold text-cream transition-colors hover:bg-ink disabled:opacity-50"
            disabled={dialogBusy}
            onClick={() => void confirmDelete()}
          >
            {dialogBusy ? 'Deleting…' : 'Delete permanently'}
          </button>
        </div>
      </AppDialog>
    </div>
  );
}
