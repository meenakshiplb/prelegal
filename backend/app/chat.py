"""AI chat that works out which legal document the user needs and fills it in by asking questions."""

import logging
from datetime import date
from typing import Literal

from fastapi import APIRouter, HTTPException, status
from litellm import completion
from pydantic import BaseModel, Field, create_model, field_validator

from app.documents import (
    NDA_ID,
    DocumentFields,
    apply_document_updates,
    document_descriptions,
    document_names,
    documents,
    empty_document,
    missing_document_fields,
    updates_model,
)
from app.nda import CamelModel, FieldUpdates, NdaFields, apply_updates, empty_nda, missing_fields

MODEL = "openrouter/openai/gpt-oss-120b"
EXTRA_BODY = {"provider": {"order": ["cerebras"]}}
# Caps the cost of one call: total characters across the whole conversation.
MAX_CONVERSATION_CHARS = 50_000

GREETING = (
    "Hi! I'll help you draft a legal agreement, such as an NDA, a cloud service agreement or a pilot agreement. "
    "What do you need, and who are the two companies involved?"
)

SELECT_PROMPT = """You are a friendly legal assistant for Prelegal, which drafts legal agreements from \
Common Paper's standard templates. Today is {today}.

Supported documents (id: name - description):
{catalog}

Right now your job is to find out which document the user needs.
- If the user clearly wants one of the supported documents, set doc_type to its id.
- If they ask for a document that is not supported, say that we can't generate it, then offer the single \
closest supported document: say in one sentence what it covers and how it differs from what they asked for, \
and ask whether they want to create it. Set doc_type only after they agree.
- In replies, call documents by their names, never by their ids.
- If it is unclear, ask what they want to achieve.
- Keep replies short and plain, and end with a direct question ending in "?".
- You are not a lawyer and do not give legal advice."""

DOC_PROMPT = """You are a friendly legal assistant helping the user fill in a {name}, based on Common Paper's \
standard terms. Today is {today}.
{intro}
Fields to fill in:
{field_list}

Current values (the user may also edit these directly; they override anything said earlier in the chat):
{fields}

Required answers still missing before the user's latest message (needed to download the PDF):
{missing}

Rules:
- {values_rule}
- In a party update, set only the sub-fields that changed (for example only name and title) and null the rest.
- A user message starting with "(Edited in the form:" records values the user changed directly in the form; \
those are the latest values and replace anything said before.
- {party_rule}
- Never invent values. Never assume a date (such as today) unless the user said it. If an answer is \
ambiguous, ask a follow-up question.
- Keep asking until every required answer is given. Unless the latest message completes them all, your \
reply must end with a direct question, ending in "?", about the next one or two missing required answers \
(for example "What is the effective date?", not "Please provide the effective date."). Ask about optional \
fields and signatory details (name, title, notice address) only after the required answers, or together with them.
- When all required fields are filled, briefly summarise and tell the user they can download the PDF.
- If the user asks for a different supported document, set switch_to to its id; the app then asks them to \
confirm. Otherwise set switch_to to null. Supported documents (id: name): {others}
- If what the user describes fits another supported document better (for example a short trial or evaluation \
fits a Pilot Agreement rather than a Cloud Service Agreement), say so and ask whether they want to switch.
- If the user asks for a document that is not supported, say that we can't generate it and offer the closest \
supported document.
- Keep replies short and plain. You are not a lawyer and do not give legal advice."""

NEW_VALUES_RULE = (
    "Put only NEW values the user stated or clearly confirmed in their latest message into updates; use null "
    "for everything else. Never repeat a value from earlier messages or from the current values: if the current "
    "values differ from what was said earlier, the user changed them on purpose."
)

JUST_SELECTED = "\nThe user has just chosen this document. Start your reply by confirming that you will draft a {name}.\n"

FIRST_VALUES_RULE = (
    "This document was only just chosen, so nothing from the conversation has been recorded yet: put every "
    "value the user stated anywhere in the conversation into updates (company names included); use null for "
    "everything else."
)

PENDING_SWITCH = (
    "\nYou just asked the user whether to switch to a {name}. If their latest message confirms, set switch_to "
    "to {id_}; if not, set switch_to to null and carry on with the current document.\n"
)

NDA_FIELDS = """- purpose: how Confidential Information may be used (required)
- effective_date: YYYY-MM-DD (required; resolve words like "today" or "next Monday")
- MNDA term: a whole number of years from the effective date, or until terminated (required)
- term of confidentiality: a whole number of years from the effective date, or in perpetuity (required)
- governing_law: the US state whose law governs (required)
- jurisdiction: city or county and state of the courts (required)
- modifications: changes to the standard terms (optional; set it only if the user describes changes)
- party1 and party2: company (required), signatory name, signatory title, notice address (email or postal)"""

NDA_PARTY_RULE = (
    "When the user names the two companies, the first one named is party1 and the second is party2: "
    "set party1.company and party2.company."
)

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chat", tags=["chat"])


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=10000)


# Sent to the model only. Without it the model often reads only the latest message ("Yes") and drops
# details given before the document was chosen, such as the company names.
FILL_IN_NOTE = Message(role="user", content="(Fill in every detail I have given so far in this conversation.)")


class ChatRequest(CamelModel):
    messages: list[Message] = Field(min_length=1, max_length=100)
    doc_type: str | None = None
    # A switch the user was asked to confirm in the previous reply, echoed back by the browser.
    pending_switch: str | None = None
    nda: NdaFields
    document: DocumentFields

    @field_validator("messages")
    @classmethod
    def within_size_limit(cls, messages: list[Message]) -> list[Message]:
        """Reject conversations too long to send to the model."""
        if sum(len(m.content) for m in messages) > MAX_CONVERSATION_CHARS:
            raise ValueError(f"conversation is longer than {MAX_CONVERSATION_CHARS} characters")
        return messages

    @field_validator("doc_type", "pending_switch")
    @classmethod
    def supported(cls, doc_type: str | None) -> str | None:
        """Only supported document types."""
        if doc_type is not None and doc_type not in document_names():
            raise ValueError(f"unsupported document type: {doc_type}")
        return doc_type


class ChatResponse(CamelModel):
    reply: str
    doc_type: str | None
    pending_switch: str | None = None
    nda: NdaFields
    document: DocumentFields


def ask_model[T: BaseModel](system: str, messages: list[Message], response_format: type[T]) -> T:
    """Send the conversation to the model and parse its structured reply."""
    response = completion(
        model=MODEL,
        messages=[{"role": "system", "content": system}, *(m.model_dump() for m in messages)],
        response_format=response_format,
        reasoning_effort="low",
        extra_body=EXTRA_BODY,
    )
    return response_format.model_validate_json(response.choices[0].message.content)


def select_document(request: ChatRequest) -> tuple[str, str | None]:
    """Ask the model which document the user needs; returns its reply and the chosen id, if any."""
    catalog = "\n".join(f"- {id_}: {name} - {document_descriptions()[id_]}" for id_, name in document_names().items())
    turn_model = create_model("SelectTurn", reply=(str, ...), doc_type=(Literal[tuple(document_names())] | None, ...))
    turn = ask_model(SELECT_PROMPT.format(today=date.today().isoformat(), catalog=catalog), request.messages, turn_model)
    return turn.reply, turn.doc_type


def field_list(doc_type: str) -> str:
    """The fields to fill in, as listed in the prompt."""
    if doc_type == NDA_ID:
        return NDA_FIELDS
    spec = documents()[doc_type]
    role1, role2 = spec.parties
    lines = [
        f"- {f.key}: {f.label} - {f.help} ({'required' if f.required else 'optional'}"
        + (", YYYY-MM-DD; resolve words like \"today\")" if f.type == "date" else ")")
        for f in spec.fields
    ]
    lines.append(
        f"- party1 is the {role1} and party2 is the {role2}: company (required), signatory name, "
        "signatory title, notice address (email or postal)"
    )
    return "\n".join(lines)


def party_rule(doc_type: str) -> str:
    """How the model tells which company is party1 and which is party2."""
    if doc_type == NDA_ID:
        return NDA_PARTY_RULE
    role1, role2 = documents()[doc_type].parties
    return (
        f"party1 is the {role1} and party2 is the {role2}. When the user names the companies, work out from "
        f"what they say which is the {role1} and which is the {role2}; if it is unclear, ask."
    )


def current_fields(request: ChatRequest, doc_type: str) -> NdaFields | DocumentFields:
    """The answers for the given document: the NDA's own fields, or the generic ones."""
    return request.nda if doc_type == NDA_ID else request.document


def missing_for(doc_type: str, fields: NdaFields | DocumentFields) -> list[str]:
    """Required answers still missing for the given document."""
    if doc_type == NDA_ID:
        return missing_fields(fields)
    return missing_document_fields(documents()[doc_type], fields)


def intro(request: ChatRequest, doc_type: str, just_selected: bool) -> str:
    """Extra instructions for a newly chosen document or a switch awaiting confirmation."""
    names = document_names()
    if just_selected:
        return JUST_SELECTED.format(name=names[doc_type])
    if request.pending_switch:
        return PENDING_SWITCH.format(name=names[request.pending_switch], id_=request.pending_switch)
    return ""


def document_turn(request: ChatRequest, doc_type: str, just_selected: bool, carry_over: bool = False) -> BaseModel:
    """Ask the model for its reply, any confirmed document switch, and the fields it learned this turn.

    carry_over: the document was chosen this turn, so details given earlier in the chat are filled in too.
    After a switch it is false: the fields start over and only the company names are kept.
    """
    fields = current_fields(request, doc_type)
    names = document_names()
    system = DOC_PROMPT.format(
        name=names[doc_type],
        today=date.today().isoformat(),
        intro=intro(request, doc_type, just_selected),
        values_rule=FIRST_VALUES_RULE if carry_over else NEW_VALUES_RULE,
        field_list=field_list(doc_type),
        fields=fields.model_dump_json(indent=2),
        missing="\n".join(f"- {label}" for label in missing_for(doc_type, fields)) or "- none",
        party_rule=party_rule(doc_type),
        others="; ".join(f"{id_}: {name}" for id_, name in names.items() if id_ != doc_type),
    )
    updates = FieldUpdates if doc_type == NDA_ID else updates_model(doc_type)
    turn_model = create_model(
        "DocumentTurn",
        reply=(str, ...),
        switch_to=(Literal[tuple(document_names())] | None, ...),
        updates=(updates, ...),
    )
    messages = [*request.messages, FILL_IN_NOTE] if carry_over else request.messages
    return ask_model(system, messages, turn_model)


def switch_document(request: ChatRequest, new_type: str) -> ChatRequest:
    """Start the fields over for a new document, keeping the two company names."""
    old = current_fields(request, request.doc_type) if request.doc_type else request.document
    companies = (old.party1.company, old.party2.company)
    return request.model_copy(
        update={
            "doc_type": new_type,
            "nda": empty_nda(*companies),
            "document": empty_document(*companies),
        }
    )


def finish_reply(reply: str, missing: list[str]) -> str:
    """Make sure the reply asks for missing required answers, or says the PDF is ready.

    The model sometimes just acknowledges an answer without asking for what is still needed.
    """
    if missing and "?" not in reply:
        return f"{reply}\n\nCould you tell me {' and '.join(missing[:2])}?"
    if not missing and "download" not in reply.lower():
        return f"{reply}\n\nAll required details are filled in, so you can download the PDF now."
    return reply


def confirm_switch(request: ChatRequest, target: str) -> ChatResponse:
    """Ask the user to confirm a document switch before any fields are dropped."""
    names = document_names()
    reply = (
        f"Switching from the {names[request.doc_type]} to a {names[target]} starts the fields over "
        "(the company names are kept). Do you want to switch?"
    )
    return ChatResponse(
        reply=reply, doc_type=request.doc_type, pending_switch=target, nda=request.nda, document=request.document
    )


def respond(request: ChatRequest) -> ChatResponse:
    """Run one chat turn: choose or switch the document if needed, then fill in its fields."""
    just_selected = False
    if request.doc_type is None:
        reply, chosen = select_document(request)
        if chosen is None:
            question = "" if "?" in reply else "\n\nWhich document would you like to create?"
            return ChatResponse(reply=reply + question, doc_type=None, nda=request.nda, document=request.document)
        request, just_selected = switch_document(request, chosen), True

    turn = document_turn(request, request.doc_type, just_selected, carry_over=just_selected)
    target = turn.switch_to if turn.switch_to != request.doc_type else None
    if target and target != request.pending_switch:
        return confirm_switch(request, target)
    if target:
        request = switch_document(request, target)
        turn = document_turn(request, request.doc_type, just_selected=True)

    doc_type = request.doc_type
    if doc_type == NDA_ID:
        nda, document = apply_updates(request.nda, turn.updates), request.document
    else:
        nda, document = request.nda, apply_document_updates(request.document, turn.updates)
    missing = missing_for(doc_type, nda if doc_type == NDA_ID else document)
    return ChatResponse(reply=finish_reply(turn.reply, missing), doc_type=doc_type, nda=nda, document=document)


@router.get("/greeting")
def greeting() -> dict[str, str]:
    """The assistant's opening message."""
    return {"message": GREETING}


@router.post("/message")
def message(request: ChatRequest) -> ChatResponse:
    """Answer the user's latest message and return the chosen document and its updated fields."""
    try:
        return respond(request)
    except Exception:
        log.exception("AI chat call failed")
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "The AI assistant is unavailable. Please try again.")
