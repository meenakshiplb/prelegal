import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchGreeting, sendChat } from "./chat";
import { defaultFormData } from "./nda/coverPage";

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());

describe("chat API client", () => {
  it("fetches the greeting", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ message: "Hi!" })));
    expect(await fetchGreeting()).toBe("Hi!");
  });

  it("posts the conversation and current fields", async () => {
    const fields = defaultFormData();
    const fetchMock = vi.fn(async () => jsonResponse({ reply: "Thanks", fields }));
    vi.stubGlobal("fetch", fetchMock);

    const messages = [{ role: "user" as const, content: "Acme and Globex" }];
    expect(await sendChat(messages, fields)).toEqual({ reply: "Thanks", fields });

    const [path, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe("/api/chat/message");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ messages, fields });
  });

  it("surfaces the server's error message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ detail: "The AI assistant is unavailable." }, 502)));
    await expect(sendChat([], defaultFormData())).rejects.toThrow("The AI assistant is unavailable.");
  });

  it("falls back to a generic error when the body is not JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("Bad gateway", { status: 502 })));
    await expect(fetchGreeting()).rejects.toThrow("Something went wrong. Please try again.");
  });
});
