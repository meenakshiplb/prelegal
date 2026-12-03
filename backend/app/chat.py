"""AI chat that drafts the Mutual NDA by asking the user questions."""

import logging
from datetime import date
from typing import Literal

from fastapi import APIRouter, HTTPException, status
from litellm import completion
from pydantic import BaseModel, Field, field_validator

from app.nda import FieldUpdates, NdaFields, apply_updates, missing_fields

MODEL = "openrouter/openai/gpt-oss-120b"
EXTRA_BODY = {"provider": {"order": ["cerebras"]}}
# Caps the cost of one call: total characters across the whole conversation.
MAX_CONVERSATION_CHARS = 50_000

GREETING = (
    "Hi! I'll help you draft a Mutual Non-Disclosure Agreement. "
    "To start, which two companies are entering into the NDA, and what is the purpose of sharing confidential information?"
)

SYSTEM_PROMPT = """You are a friendly legal assistant helping the user fill in the cover page of a \
Common Paper Mutual Non-Disclosure Agreement (MNDA). Today is {today}.

Fields to fill in:
- purpose: how Confidential Information may be used (required)
- effective_date: YYYY-MM-DD (required; resolve words like "today" or "next Monday")
- MNDA term: a whole number of years from the effective date, or until terminated (required)
- term of confidentiality: a whole number of years from the effective date, or in perpetuity (required)
- governing_law: the US state whose law governs (required)
- jurisdiction: city or county and state of the courts (required)
- modifications: changes to the standard terms (optional; set it only if the user describes changes)
- party1 and party2: company (required), signatory name, signatory title, notice address (email or postal)

Current values (the user may also edit these directly; they override anything said earlier in the chat):
{fields}

Required answers still missing before the user's latest message (needed to download the PDF):
{missing}

Rules:
- Put only NEW values the user stated or clearly confirmed in their latest message into updates; use null \
for everything else. Never repeat a value from earlier messages or from the current values: if the current \
values differ from what was said earlier, the user changed them on purpose.
- In a party update, set only the sub-fields that changed (for example only name and title) and null the rest.
- A user message starting with "(Edited in the form:" records values the user changed directly in the form; \
those are the latest values and replace anything said before.
- When the user names the two companies, the first one named is party1 and the second is party2: \
  set party1.company and party2.company.
- Never invent values. If an answer is ambiguous, ask a follow-up question.
- Keep asking until every required answer is given. Unless the latest message completes them all, your \
reply must end with a direct question, ending in "?", about the next one or two missing required answers \
(for example "What is the effective date?", not "Please provide the effective date."). Ask about the optional \
signatory details (name, title, notice address) only after the required answers, or together with them.
- When all required fields are filled, briefly summarise and tell the user they can download the PDF.
- Keep replies short and plain. You are not a lawyer and do not give legal advice."""

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chat", tags=["chat"])


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=10000)


class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=100)
    fields: NdaFields

    @field_validator("messages")
    @classmethod
    def within_size_limit(cls, messages: list[Message]) -> list[Message]:
        """Reject conversations too long to send to the model."""
        if sum(len(m.content) for m in messages) > MAX_CONVERSATION_CHARS:
            raise ValueError(f"conversation is longer than {MAX_CONVERSATION_CHARS} characters")
        return messages


class ChatResponse(BaseModel):
    reply: str
    fields: NdaFields


class AiTurn(BaseModel):
    """Structured output the model must return."""

    reply: str
    updates: FieldUpdates


def ask_ai(request: ChatRequest) -> AiTurn:
    """Send the conversation to the model and parse its structured reply."""
    missing = missing_fields(request.fields)
    system = SYSTEM_PROMPT.format(
        today=date.today().isoformat(),
        fields=request.fields.model_dump_json(indent=2),
        missing="\n".join(f"- {label}" for label in missing) or "- none",
    )
    messages = [{"role": "system", "content": system}, *(m.model_dump() for m in request.messages)]
    response = completion(
        model=MODEL, messages=messages, response_format=AiTurn, reasoning_effort="low", extra_body=EXTRA_BODY
    )
    return AiTurn.model_validate_json(response.choices[0].message.content)



def finish_reply(reply: str, missing: list[str]) -> str:
    """Make sure the reply asks for missing required answers, or says the PDF is ready.

    The model sometimes just acknowledges an answer without asking for what is still needed.
    """
    if missing and "?" not in reply:
        return f"{reply}\n\nCould you tell me {' and '.join(missing[:2])}?"
    if not missing and "download" not in reply.lower():
        return f"{reply}\n\nAll required details are filled in, so you can download the PDF now."
    return reply

@router.get("/greeting")
def greeting() -> dict[str, str]:
    """The assistant's opening message."""
    return {"message": GREETING}


@router.post("/message")
def message(request: ChatRequest) -> ChatResponse:
    """Answer the user's latest message and return the updated NDA fields."""
    try:
        turn = ask_ai(request)
    except Exception:
        log.exception("AI chat call failed")
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "The AI assistant is unavailable. Please try again.")
    fields = apply_updates(request.fields, turn.updates)
    return ChatResponse(reply=finish_reply(turn.reply, missing_fields(fields)), fields=fields)
