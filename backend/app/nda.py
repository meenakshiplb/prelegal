"""Mutual NDA cover page fields, merging the AI's updates into them, and what is still missing."""

import re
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


def empty_nda(company1: str = "", company2: str = "") -> NdaFields:
    """A blank NDA, optionally keeping the two company names already given."""
    return NdaFields(
        mnda_term=MndaTerm(kind="years"),
        confidentiality_term=ConfidentialityTerm(kind="years"),
        party1=Party(company=company1),
        party2=Party(company=company2),
    )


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


def merge_parties(merged: BaseModel, updates: BaseModel) -> None:
    """Apply the non-null sub-fields of updates.party1 and updates.party2 to merged, in place."""
    for key in ("party1", "party2"):
        if (party := getattr(updates, key)) is not None:
            setattr(merged, key, getattr(merged, key).model_copy(update=party.model_dump(exclude_none=True)))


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

    merge_parties(merged, updates)
    return merged


def valid_years(years: int | None) -> bool:
    return years is not None and years >= 1


def missing_fields(fields: NdaFields) -> list[str]:
    """Required answers still missing, worded for the user, in the order to ask for them.

    Mirrors missingFields() in the frontend, which decides when the PDF can be downloaded.
    """
    checks = [
        (fields.party1.company.strip(), "Party 1's company name"),
        (fields.party2.company.strip(), "Party 2's company name"),
        (fields.purpose.strip(), "the purpose of sharing confidential information"),
        (re.fullmatch(r"\d{4}-\d{2}-\d{2}", fields.effective_date), "the effective date"),
        (
            fields.mnda_term.kind == "untilTerminated" or valid_years(fields.mnda_term.years),
            "the MNDA term (a number of years, or until terminated)",
        ),
        (
            fields.confidentiality_term.kind == "perpetual" or valid_years(fields.confidentiality_term.years),
            "the term of confidentiality (a number of years, or in perpetuity)",
        ),
        (fields.governing_law.strip(), "the governing law (US state)"),
        (fields.jurisdiction.strip(), "the jurisdiction (city or county and state of the courts)"),
    ]
    return [label for answered, label in checks if not answered]
