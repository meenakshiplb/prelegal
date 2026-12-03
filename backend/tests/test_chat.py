import os

import pytest

from app import chat
from app.chat import AiTurn, ChatRequest, ask_ai, finish_reply
from tests.test_nda import COMPLETE, EMPTY, updates

HISTORY = [
    {"role": "assistant", "content": chat.GREETING},
    {"role": "user", "content": "Acme and Globex, Delaware law."},
]


def fake_ai(turn: AiTurn):
    calls = []

    def fake(request: ChatRequest) -> AiTurn:
        calls.append(request)
        return turn

    return fake, calls


def test_greeting(client):
    assert client.get("/api/chat/greeting").json() == {"message": chat.GREETING}


def test_message_merges_ai_updates(client, monkeypatch):
    fake, calls = fake_ai(AiTurn(reply="Which courts?", updates=updates(governing_law="Delaware")))
    monkeypatch.setattr(chat, "ask_ai", fake)
    fields = {**EMPTY, "purpose": "Typed by hand"}

    response = client.post("/api/chat/message", json={"messages": HISTORY, "fields": fields})

    assert response.status_code == 200
    body = response.json()
    assert body["reply"] == "Which courts?"
    assert body["fields"]["governingLaw"] == "Delaware"
    assert body["fields"]["purpose"] == "Typed by hand"
    assert calls[0].messages[-1].content == "Acme and Globex, Delaware law."


def test_message_rejects_invalid_input(client):
    assert client.post("/api/chat/message", json={"messages": [], "fields": EMPTY}).status_code == 422
    bad_role = [{"role": "system", "content": "hi"}]
    assert client.post("/api/chat/message", json={"messages": bad_role, "fields": EMPTY}).status_code == 422
    assert client.post("/api/chat/message", json={"messages": HISTORY}).status_code == 422


def test_message_rejects_too_long_conversation(client):
    long = [{"role": "user", "content": "x" * 10_000}] * 6
    response = client.post("/api/chat/message", json={"messages": long, "fields": EMPTY})
    assert response.status_code == 422


def test_message_returns_502_when_ai_fails(client, monkeypatch):
    def broken(request):
        raise RuntimeError("provider down")

    monkeypatch.setattr(chat, "ask_ai", broken)
    response = client.post("/api/chat/message", json={"messages": HISTORY, "fields": EMPTY})
    assert response.status_code == 502


def test_ask_ai_sends_prompt_and_parses_reply(monkeypatch):
    sent = {}

    class FakeResponse:
        choices = [type("Choice", (), {"message": type("Msg", (), {"content": AiTurn(
            reply="Thanks!", updates=updates(purpose="Partnership")).model_dump_json()})})]

    def fake_completion(**kwargs):
        sent.update(kwargs)
        return FakeResponse()

    monkeypatch.setattr(chat, "completion", fake_completion)
    turn = ask_ai(ChatRequest.model_validate({"messages": HISTORY, "fields": EMPTY}))

    assert turn.updates.purpose == "Partnership"
    assert sent["model"] == chat.MODEL
    assert sent["response_format"] is AiTurn
    assert sent["extra_body"] == chat.EXTRA_BODY
    assert sent["messages"][0]["role"] == "system"
    assert sent["messages"][1:] == HISTORY


@pytest.mark.skipif(not os.environ.get("OPENROUTER_API_KEY"), reason="needs OPENROUTER_API_KEY")
def test_live_ai_extracts_fields():
    request = ChatRequest.model_validate({
        "messages": [*HISTORY[:1], {"role": "user", "content": "Acme Inc and Globex LLC, to evaluate a joint venture. Delaware law."}],
        "fields": EMPTY,
    })
    turn = ask_ai(request)
    assert turn.reply
    assert turn.updates.governing_law == "Delaware"
    assert "Acme" in (turn.updates.party1.company if turn.updates.party1 else "") + (
        turn.updates.party2.company if turn.updates.party2 else "")


def test_finish_reply_asks_for_the_next_missing_answers():
    reply = finish_reply("Got it.", ["Party 1's company name", "the effective date", "the governing law (US state)"])
    assert reply == "Got it.\n\nCould you tell me Party 1's company name and the effective date?"


def test_finish_reply_keeps_a_reply_that_already_asks():
    assert finish_reply("Which state's law applies?", ["the governing law (US state)"]) == (
        "Which state's law applies?"
    )


def test_finish_reply_says_the_pdf_is_ready_when_complete():
    assert finish_reply("Thanks!", []).endswith("you can download the PDF now.")
    assert finish_reply("All set, you can download the PDF.", []) == "All set, you can download the PDF."


def test_message_keeps_asking_while_required_answers_are_missing(client, monkeypatch):
    fake, _ = fake_ai(AiTurn(reply="Got it.", updates=updates(governing_law="Delaware")))
    monkeypatch.setattr(chat, "ask_ai", fake)
    body = client.post("/api/chat/message", json={"messages": HISTORY, "fields": EMPTY}).json()
    assert body["reply"] == "Got it.\n\nCould you tell me Party 1's company name and Party 2's company name?"


def test_ask_ai_tells_the_model_what_is_missing(monkeypatch):
    sent = {}

    def fake_completion(**kwargs):
        sent.update(kwargs)
        raise RuntimeError("stop after capturing the prompt")

    monkeypatch.setattr(chat, "completion", fake_completion)
    fields = {**COMPLETE, "jurisdiction": ""}
    with pytest.raises(RuntimeError):
        ask_ai(ChatRequest.model_validate({"messages": HISTORY, "fields": fields}))
    system = sent["messages"][0]["content"]
    assert "- the jurisdiction (city or county and state of the courts)" in system
    assert "- the governing law" not in system
