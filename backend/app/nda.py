"""Mutual NDA cover page fields, and merging the AI's updates into them."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    """Uses camelCase in JSON to match the frontend's NdaFormData."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class Party(CamelModel):
    company: str = Field("", max_length=500)
    name: str = Field("", max_length=500)
    title: str = Field("", max_length=500)
    notice_address: str = Field("", max_length=500)


class MndaTerm(CamelModel):
    kind: Literal["years", "untilTerminated"]
    years: int | None = None


class ConfidentialityTerm(CamelModel):
    kind: Literal["years", "perpetual"]
    years: int | None = None


class NdaFields(CamelModel):
    """Everything on the Mutual NDA cover page; empty or null means not answered yet."""

    purpose: str = Field("", max_length=2000)
    effective_date: str = Field("", max_length=10)
    mnda_term: MndaTerm
    confidentiality_term: ConfidentialityTerm
    governing_law: str = Field("", max_length=500)
    jurisdiction: str = Field("", max_length=500)
    modifications: str = Field("", max_length=5000)
    party1: Party
    party2: Party


class PartyUpdate(BaseModel):
    company: str | None
    name: str | None
    title: str | None
    notice_address: str | None


class FieldUpdates(BaseModel):
    """Values the AI learned this turn; null means unchanged."""

    purpose: str | None
    effective_date: str | None = Field(description="YYYY-MM-DD")
    mnda_term_years: int | None
    mnda_term_until_terminated: bool | None
    confidentiality_term_years: int | None
    confidentiality_term_perpetual: bool | None
    governing_law: str | None = Field(description="US state")
    jurisdiction: str | None = Field(description="City or county and state of the courts")
    modifications: str | None
    party1: PartyUpdate | None
    party2: PartyUpdate | None


TEXT_FIELDS = ("purpose", "effective_date", "governing_law", "jurisdiction", "modifications")


def apply_updates(fields: NdaFields, updates: FieldUpdates) -> NdaFields:
    """Return a copy of the fields with every non-null update applied."""
    merged = fields.model_copy(deep=True)
    for name in TEXT_FIELDS:
        if (value := getattr(updates, name)) is not None:
            setattr(merged, name, value)

    if updates.mnda_term_until_terminated:
        merged.mnda_term = MndaTerm(kind="untilTerminated")
    elif updates.mnda_term_years is not None:
        merged.mnda_term = MndaTerm(kind="years", years=updates.mnda_term_years)

    if updates.confidentiality_term_perpetual:
        merged.confidentiality_term = ConfidentialityTerm(kind="perpetual")
    elif updates.confidentiality_term_years is not None:
        merged.confidentiality_term = ConfidentialityTerm(kind="years", years=updates.confidentiality_term_years)

    for key in ("party1", "party2"):
        if (party := getattr(updates, key)) is not None:
            current = getattr(merged, key)
            setattr(merged, key, current.model_copy(update=party.model_dump(exclude_none=True)))
    return merged
