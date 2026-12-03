import json
import os

import pytest

from app import chat
from app.chat import ChatRequest, finish_reply, respond
from app.documents import empty_document, updates_model
from tests.test_nda import COMPLETE, EMPTY, updates

HISTORY = [
    {"role": "assistant", "content": chat.GREETING},
    {"role": "user", "content": "Acme and Globex, Delaware law."},
]
EMPTY_DOC = empty_document().model_dump(by_alias=True)


def body(doc_type=None, nda=EMPTY, document=EMPTY_DOC, messages=HISTORY, **extra):
    return {"messages": messages, "docType": doc_type, "nda": nda, "document": document, **extra}


def nda_turn(reply, switch_to=None, **changes):
    return {"reply": reply, "switch_to": switch_to, "updates": updates(**changes).model_dump()}


def doc_turn(doc_id, reply, switch_to=None, **changes):
    model = updates_model(doc_id)
    return {"reply": reply, "switch_to": switch_to, "updates": {**dict.fromkeys(model.model_fields), **changes}}


@pytest.fixture
def ai(monkeypatch):
    """Replace the model with queued replies; records every call's arguments."""

    class FakeAi:
        def __init__(self):
            self.replies, self.calls = [], []

        def __call__(self, **kwargs):
            self.calls.append(kwargs)
            content = json.dumps(self.replies.pop(0))
            return type("R", (), {"choices": [type("C", (), {"message": type("M", (), {"content": content})})]})

        def system(self, n=-1):
            return self.calls[n]["messages"][0]["content"]

    fake = FakeAi()
    monkeypatch.setattr(chat, "completion", fake)
    return fake


def test_greeting(client):
    assert client.get("/api/chat/greeting").json() == {"message": chat.GREETING}


def test_no_document_yet_asks_which_one(client, ai):
    ai.replies.append({"reply": "Sure, I can help.", "doc_type": None})
    res = client.post("/api/chat/message", json=body()).json()
    assert res["docType"] is None
    assert res["reply"] == "Sure, I can help.\n\nWhich document would you like to create?"
    assert "pilot-agreement: Pilot Agreement" in ai.system()
    assert ai.calls[0]["model"] == chat.MODEL and ai.calls[0]["extra_body"] == chat.EXTRA_BODY


def test_unsupported_request_keeps_the_selection_open(client, ai):
    ai.replies.append({"reply": "We can't create an employment contract. Would a Professional Services Agreement help?", "doc_type": None})
    res = client.post("/api/chat/message", json=body()).json()
    assert res["docType"] is None
    assert res["reply"].endswith("Would a Professional Services Agreement help?")
    assert "not supported, say that we can't generate it" in ai.system()


def test_choosing_a_document_fills_it_in_the_same_turn(client, ai):
    ai.replies += [
        {"reply": "", "doc_type": "pilot-agreement"},
        doc_turn("pilot-agreement", "I'll draft a Pilot Agreement. What is the Pilot Period?",
                 party1={"company": "Acme", "name": None, "title": None, "notice_address": None}, governingLaw="Delaware"),
    ]
    res = client.post("/api/chat/message", json=body()).json()
    assert res["docType"] == "pilot-agreement"
    assert res["document"]["party1"]["company"] == "Acme"
    assert res["document"]["terms"] == {"governingLaw": "Delaware"}
    assert "has just chosen this document" in ai.system()
    assert "put every value the user stated anywhere in the conversation" in ai.system()
    assert "put every value" not in ai.system(0)
    assert ai.calls[1]["messages"][-1] == chat.FILL_IN_NOTE.model_dump()
    assert ai.calls[1]["messages"][-2] == HISTORY[-1]
    assert "- pilotPeriod: Pilot Period" in ai.system()


def test_nda_path_merges_updates_and_keeps_hand_edits(client, ai):
    ai.replies.append(nda_turn("Which courts?", governing_law="Delaware"))
    res = client.post("/api/chat/message", json=body("mutual-nda", nda={**EMPTY, "purpose": "Typed by hand"})).json()
    assert res["nda"]["governingLaw"] == "Delaware"
    assert res["nda"]["purpose"] == "Typed by hand"
    assert ai.calls[0]["messages"][1:] == HISTORY
    assert "put every value" not in ai.system()


def test_generic_document_merges_updates_and_keeps_asking(client, ai):
    ai.replies.append(doc_turn("service-level-agreement", "Got it.", targetUptime="99.9%"))
    document = {**EMPTY_DOC, "party1": {**EMPTY_DOC["party1"], "company": "Acme"}, "party2": {**EMPTY_DOC["party2"], "company": "Globex"}}
    res = client.post("/api/chat/message", json=body("service-level-agreement", document=document)).json()
    assert res["document"]["terms"] == {"targetUptime": "99.9%"}
    assert res["reply"] == "Got it.\n\nCould you tell me the Subscription Period and the Uptime Credit?"
    assert "- the Target Uptime" in ai.system()


def test_switch_is_only_made_after_confirmation(client, ai):
    document = {**EMPTY_DOC, "party1": {**EMPTY_DOC["party1"], "company": "Acme"}, "terms": {"fees": "$1"}}
    ai.replies.append(doc_turn("cloud-service-agreement", "Sure.", switch_to="pilot-agreement", fees="$2"))
    res = client.post("/api/chat/message", json=body("cloud-service-agreement", document=document)).json()
    assert (res["docType"], res["pendingSwitch"]) == ("cloud-service-agreement", "pilot-agreement")
    assert res["document"] == document
    assert res["reply"].endswith("Do you want to switch?")

    ai.replies += [doc_turn("cloud-service-agreement", "", switch_to="pilot-agreement"),
                   doc_turn("pilot-agreement", "Switched. What is the Pilot Period?")]
    res = client.post("/api/chat/message", json=body("cloud-service-agreement", document=document, pendingSwitch="pilot-agreement")).json()
    assert (res["docType"], res["pendingSwitch"]) == ("pilot-agreement", None)
    assert res["document"]["party1"]["company"] == "Acme"
    assert res["document"]["terms"] == {}
    assert "asked the user whether to switch to a Pilot Agreement" in ai.system(1)
    assert "has just chosen this document" in ai.system(2)
    assert "put every value" not in ai.system(2)
    assert chat.FILL_IN_NOTE.model_dump() not in ai.calls[2]["messages"]


def test_choosing_a_document_and_asking_to_switch_in_one_turn_asks_to_confirm(client, ai):
    ai.replies += [
        {"reply": "", "doc_type": "cloud-service-agreement"},
        doc_turn("cloud-service-agreement", "A pilot fits better.", switch_to="pilot-agreement"),
    ]
    res = client.post("/api/chat/message", json=body()).json()
    assert (res["docType"], res["pendingSwitch"]) == ("cloud-service-agreement", "pilot-agreement")
    assert res["reply"].startswith("Switching from the Cloud Service Agreement to a Pilot Agreement")


def test_declined_switch_stays_on_the_document(client, ai):
    ai.replies.append(doc_turn("cloud-service-agreement", "OK, staying. What are the Fees?"))
    res = client.post("/api/chat/message", json=body("cloud-service-agreement", pendingSwitch="pilot-agreement")).json()
    assert (res["docType"], res["pendingSwitch"]) == ("cloud-service-agreement", None)


def test_switch_from_nda_keeps_company_names():
    request = ChatRequest.model_validate(body("mutual-nda", nda={**EMPTY, "party1": {**EMPTY["party1"], "company": "Acme"}, "purpose": "x"}))
    switched = chat.switch_document(request, "pilot-agreement")
    assert switched.document.party1.company == "Acme"
    assert switched.nda.purpose == ""


def test_message_rejects_invalid_input(client):
    post = lambda json: client.post("/api/chat/message", json=json).status_code
    assert post(body(messages=[])) == 422
    assert post(body(messages=[{"role": "system", "content": "hi"}])) == 422
    assert post(body("employment-contract")) == 422
    assert post(body(pendingSwitch="nope")) == 422
    assert post({"messages": HISTORY}) == 422


def test_message_rejects_too_long_conversation(client):
    long = [{"role": "user", "content": "x" * 10_000}] * 6
    assert client.post("/api/chat/message", json=body(messages=long)).status_code == 422


def test_message_returns_502_when_ai_fails(client, monkeypatch):
    def broken(**kwargs):
        raise RuntimeError("provider down")

    monkeypatch.setattr(chat, "completion", broken)
    assert client.post("/api/chat/message", json=body("mutual-nda")).status_code == 502


def test_nda_prompt_lists_what_is_missing(client, ai):
    ai.replies.append(nda_turn("Which courts?"))
    client.post("/api/chat/message", json=body("mutual-nda", nda={**COMPLETE, "jurisdiction": ""}))
    assert "- the jurisdiction (city or county and state of the courts)" in ai.system()
    assert "- the governing law" not in ai.system()


def test_finish_reply_asks_for_the_next_missing_answers():
    reply = finish_reply("Got it.", ["Party 1's company name", "the effective date", "the governing law (US state)"])
    assert reply == "Got it.\n\nCould you tell me Party 1's company name and the effective date?"


def test_finish_reply_keeps_a_reply_that_already_asks():
    assert finish_reply("Which state's law applies?", ["the governing law (US state)"]) == "Which state's law applies?"


def test_finish_reply_says_the_pdf_is_ready_when_complete():
    assert finish_reply("Thanks!", []).endswith("you can download the PDF now.")
    assert finish_reply("All set, you can download the PDF.", []) == "All set, you can download the PDF."


live = pytest.mark.skipif(not os.environ.get("OPENROUTER_API_KEY"), reason="needs OPENROUTER_API_KEY")


@live
def test_live_ai_picks_document_and_extracts_fields():
    request = ChatRequest.model_validate(body(messages=[HISTORY[0], {"role": "user", "content":
        "A pilot agreement please: Acme Inc is the provider, Globex LLC the customer, Delaware law."}]))
    res = respond(request)
    assert res.doc_type == "pilot-agreement"
    assert res.document.party1.company.startswith("Acme")
    assert res.document.terms.get("governingLaw") == "Delaware"


@live
def test_live_ai_does_not_pick_an_unsupported_document():
    request = ChatRequest.model_validate(body(messages=[HISTORY[0], {"role": "user", "content": "I need an employment contract."}]))
    res = respond(request)
    assert res.doc_type is None
    assert "?" in res.reply


def test_message_rejects_oversized_document_answers(client):
    for terms in ({"fees": "x" * 5001}, {"": "x"}, {"k" * 101: "x"}):
        response = client.post("/api/chat/message", json=body("pilot-agreement", document={**EMPTY_DOC, "terms": terms}))
        assert response.status_code == 422, terms
