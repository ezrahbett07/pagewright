'use client';

// Assistant chat UI: conversation sidebar + streaming message composer.
// The message stream is SSE over fetch (credentials: 'include' carries the
// session cookie to the API).
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Plus, Trash2, Send, Sparkles } from 'lucide-react';
import type {
  ConversationDetail,
  ConversationSummary,
} from '@/lib/api/server';
import { PUBLIC_API_BASE } from '@/lib/api/browser';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface StreamCallbacks {
  onDelta: (text: string) => void;
  onTool: (name: string, input: unknown) => void;
  onDone: () => void;
  onError: (message: string) => void;
}

/** POST a message and consume the SSE stream. Abortable. */
async function streamMessage(
  conversationId: string,
  content: string,
  signal: AbortSignal,
  cb: StreamCallbacks
): Promise<void> {
  const res = await fetch(
    `${PUBLIC_API_BASE}/chat/conversations/${conversationId}/messages`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ content }),
      signal,
    }
  );
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '');
    cb.onError(text || `request failed (${res.status})`);
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // SSE frames are separated by a blank line.
    let idx: number;
    while ((idx = buffer.indexOf('\n\n')) >= 0) {
      const frame = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);

      let event = 'message';
      const dataLines: string[] = [];
      for (const line of frame.split('\n')) {
        if (line.startsWith('event: ')) event = line.slice(7).trim();
        else if (line.startsWith('data: ')) dataLines.push(line.slice(6));
      }
      if (!dataLines.length) continue;

      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(dataLines.join('\n'));
      } catch {
        continue;
      }

      if (event === 'delta') cb.onDelta(String(payload.text ?? ''));
      else if (event === 'tool') cb.onTool(String(payload.name ?? ''), payload.input);
      else if (event === 'error') cb.onError(String(payload.message ?? 'stream error'));
      else if (event === 'done') cb.onDone();
    }
  }
}

interface LocalMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  tools: { name: string; input: unknown }[];
  streaming?: boolean;
}

export function AssistantClient({
  initialConversations,
  initialActiveId,
  initialMessages,
}: {
  initialConversations: ConversationSummary[];
  initialActiveId: string | null;
  initialMessages: ConversationDetail['messages'];
}) {
  const [conversations, setConversations] = useState(initialConversations);
  const [activeId, setActiveId] = useState<string | null>(initialActiveId);
  const [messages, setMessages] = useState<LocalMessage[]>(() =>
    initialMessages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      tools: Array.isArray(m.toolCalls)
        ? (m.toolCalls as { name: string; input: unknown }[])
        : [],
    }))
  );
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadConversation = useCallback(async (id: string) => {
    const res = await fetch(`${PUBLIC_API_BASE}/chat/conversations/${id}`, {
      credentials: 'include',
    });
    if (!res.ok) return;
    const { conversation } = (await res.json()) as {
      conversation: ConversationDetail;
    };
    setActiveId(id);
    setMessages(
      conversation.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        tools: Array.isArray(m.toolCalls)
          ? (m.toolCalls as { name: string; input: unknown }[])
          : [],
      }))
    );
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function createConversation() {
    abortRef.current?.abort();
    const res = await fetch(`${PUBLIC_API_BASE}/chat/conversations`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (!res.ok) return;
    const { conversation } = (await res.json()) as {
      conversation: { id: string; title: string };
    };
    setConversations((prev) => [
      {
        id: conversation.id,
        title: conversation.title,
        siteId: null,
        updatedAt: new Date().toISOString(),
        _count: { messages: 0 },
      },
      ...prev,
    ]);
    setActiveId(conversation.id);
    setMessages([]);
  }

  async function removeConversation(id: string) {
    await fetch(`${PUBLIC_API_BASE}/chat/conversations/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) {
      setActiveId(null);
      setMessages([]);
    }
  }

  async function send() {
    const content = input.trim();
    if (!content || !activeId || busy) return;

    setInput('');
    setBusy(true);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', content, tools: [] },
      {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: '',
        tools: [],
        streaming: true,
      },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;

    await streamMessage(activeId, content, controller.signal, {
      onDelta: (text) =>
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === 'assistant') last.content += text;
          return next;
        }),
      onTool: (name, toolInput) =>
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === 'assistant') last.tools = [...last.tools, { name, input: toolInput }];
          return next;
        }),
      onDone: () =>
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === 'assistant') delete last.streaming;
          return next;
        }),
      onError: (message) =>
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === 'assistant') {
            last.content += last.content ? `\n\n⚠️ ${message}` : `⚠️ ${message}`;
            delete last.streaming;
          }
          return next;
        }),
    });

    setBusy(false);
    abortRef.current = null;
  }

  return (
    <div className="flex h-[calc(100vh-7rem)] gap-4">
      <aside className="w-64 shrink-0 space-y-3">
        <Button onClick={createConversation} className="w-full gap-2">
          <Plus className="h-4 w-4" />
          New chat
        </Button>
        <div className="space-y-1 overflow-y-auto">
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`group flex items-center gap-1 rounded-md border px-2 py-1.5 text-sm ${
                activeId === c.id
                  ? 'border-blue-300 bg-blue-50'
                  : 'border-gray-200 hover:bg-gray-50'
              }`}
            >
              <button
                type="button"
                className="flex-1 truncate text-left"
                onClick={() => loadConversation(c.id)}
                title={c.title}
              >
                {c.title}
              </button>
              <button
                type="button"
                title="Delete chat"
                className="text-gray-300 opacity-0 hover:text-red-600 group-hover:opacity-100"
                onClick={() => removeConversation(c.id)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          {conversations.length === 0 ? (
            <p className="text-xs text-gray-400">No conversations yet.</p>
          ) : null}
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col rounded-lg border border-gray-200 bg-white">
        <header className="flex items-center gap-2 border-b border-gray-200 px-4 py-2 text-sm font-medium">
          <Sparkles className="h-4 w-4 text-blue-600" />
          Assistant
          <span className="ml-auto text-xs text-gray-400">
            {busy ? 'thinking…' : 'ready'}
          </span>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <p className="py-12 text-center text-sm text-gray-400">
              Ask about your sites and pages, or tell me what to change.
            </p>
          ) : null}
          {messages.map((m) => (
            <div
              key={m.id}
              className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}
            >
              <div
                className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                  m.role === 'user' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-800'
                }`}
              >
                {m.tools.map((t, i) => (
                  <div key={i} className="mb-1 rounded bg-white/60 px-2 py-1 text-xs text-gray-500">
                    🔧 {t.name}
                  </div>
                ))}
                <span className="whitespace-pre-wrap">{m.content}</span>
                {m.streaming ? <span className="animate-pulse">▍</span> : null}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        <form
          className="flex gap-2 border-t border-gray-200 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={activeId ? 'Message the assistant…' : 'Start a new chat first'}
            disabled={!activeId || busy}
          />
          <Button type="submit" disabled={!activeId || busy || !input.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </section>
    </div>
  );
}