import type { NdaFormData } from "./nda/types";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatReply {
  reply: string;
  fields: NdaFormData;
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

/** Sends the conversation and current fields; returns the AI's reply and the updated fields. */
export function sendChat(messages: ChatMessage[], fields: NdaFormData): Promise<ChatReply> {
  return request<ChatReply>("/api/chat/message", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, fields }),
  });
}
