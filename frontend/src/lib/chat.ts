import type { DocumentFields } from "./documents/types";
import type { NdaFormData } from "./nda/types";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** What the chat works on: the chosen document (null until chosen) and the answers for it. */
export interface ChatState {
  docType: string | null;
  /** A document switch the AI asked the user to confirm; sent back with the next message. */
  pendingSwitch: string | null;
  nda: NdaFormData;
  document: DocumentFields;
}

export interface ChatReply extends ChatState {
  reply: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.detail === "string" ? body.detail : "Something went wrong. Please try again.");
  }
  return response.json();
}

/** The assistant's opening message. */
export async function fetchGreeting(): Promise<string> {
  return (await request<{ message: string }>("/api/chat/greeting")).message;
}

/** Sends the conversation and current state; returns the AI's reply and the updated state. */
export function sendChat(messages: ChatMessage[], state: ChatState): Promise<ChatReply> {
  return request<ChatReply>("/api/chat/message", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, ...state }),
  });
}
