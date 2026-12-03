import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchGreeting, sendChat } from "./chat";
import { emptyDocument } from "./documents/cover";
import { defaultFormData } from "./nda/coverPage";

const STATE = { docType: null, pendingSwitch: null, nda: defaultFormData(), document: emptyDocument() };

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());

describe("chat API client", () => {
  it("fetches the greeting", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ message: "Hi!" })));
    expect(await fetchGreeting()).toBe("Hi!");
  });

  it("posts the conversation and current state", async () => {
    const reply = { ...STATE, docType: "pilot-agreement", reply: "Thanks" };
    const fetchMock = vi.fn(async () => jsonResponse(reply));
    vi.stubGlobal("fetch", fetchMock);

    const messages = [{ role: "user" as const, content: "A pilot for Acme" }];
    expect(await sendChat(messages, STATE)).toEqual(reply);

    const [path, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe("/api/chat/message");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ messages, ...STATE });
  });

  it("surfaces the server's error message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ detail: "The AI assistant is unavailable." }, 502)));
    await expect(sendChat([], STATE)).rejects.toThrow("The AI assistant is unavailable.");
  });

  it("falls back to a generic error when the body is not JSON", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("Bad gateway", { status: 502 })));
    await expect(fetchGreeting()).rejects.toThrow("Something went wrong. Please try again.");
  });
});
