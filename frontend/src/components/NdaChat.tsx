"use client";

import { useEffect, useRef, useState } from "react";
import { type ChatMessage, fetchGreeting, sendChat } from "@/lib/chat";
import { editNote } from "@/lib/nda/edits";
import type { NdaFormData } from "@/lib/nda/types";

interface NdaChatProps {
  data: NdaFormData;
  onChange: (data: NdaFormData) => void;
  /** Edits made in the form since the last message, reported to the AI with the next one. */
  formEdits: Record<string, string>;
  onEditsSent: () => void;
  /** Called when a reply starts or finishes, so the form can be locked meanwhile. */
  onPendingChange: (pending: boolean) => void;
}

/** Freeform chat with the AI, which fills in the NDA fields from the user's answers. */
export function NdaChat({ data, onChange, formEdits, onEditsSent, onPendingChange }: NdaChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchGreeting()
      .then((message) => setMessages([{ role: "assistant", content: message }]))
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    // Scroll only the message list, never the page.
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, pending]);

  async function send() {
    const content = input.trim();
    if (!content || pending) return;
    const history: ChatMessage[] = [...messages, ...editNote(formEdits), { role: "user", content }];
    onEditsSent();
    setMessages(history);
    setInput("");
    setError("");
    setPending(true);
    onPendingChange(true);
    try {
      const { reply, fields } = await sendChat(history, data);
      setMessages([...history, { role: "assistant", content: reply }]);
      onChange(fields);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
      onPendingChange(false);
      inputRef.current?.focus();
    }
  }

  return (
    <div className="flex h-[36rem] flex-col rounded-lg border border-slate-200 bg-white">
      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <p
              className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${
                m.role === "user" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-900"
              }`}
            >
              {m.content}
            </p>
          </div>
        ))}
        {pending && <p className="text-sm text-slate-500">Thinking…</p>}
        {error && <p className="text-sm text-red-700">{error}</p>}
      </div>
      <form
        className="flex gap-2 border-t border-slate-200 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          ref={inputRef}
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="Type your answer… (Enter to send, Shift+Enter for a new line)"
          aria-label="Message to the AI assistant"
          className="flex-1 resize-none rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        />
        <button
          type="submit"
          disabled={pending || !input.trim()}
          className="self-end rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-400"
        >
          Send
        </button>
      </form>
    </div>
  );
}
