"""Supported document types other than the Mutual NDA, defined by templates/fields.json."""

import json
import os
import re
from functools import cache
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, create_model

from app.nda import CamelModel, Party, PartyUpdate, merge_parties

TEMPLATES_DIR = Path(os.environ.get("TEMPLATES_DIR", Path(__file__).resolve().parents[2] / "templates"))

NDA_ID = "mutual-nda"
NDA_NAME = "Mutual Non-Disclosure Agreement"


class FieldSpec(BaseModel):
    key: str
    label: str
    type: Literal["text", "longtext", "date"]
    required: bool
    help: str


class SectionSpec(BaseModel):
    title: str
    fields: list[FieldSpec]


class DocumentSpec(BaseModel):
    id: str
    name: str
    template: str
    layout: Literal["generic", "csa", "pilot"]
    parties: tuple[str, str]
    sections: list[SectionSpec]

    @property
    def fields(self) -> list[FieldSpec]:
        return [f for section in self.sections for f in section.fields]


FieldKey = Annotated[str, StringConstraints(min_length=1, max_length=100)]
FieldValue = Annotated[str, StringConstraints(max_length=5000)]


class DocumentFields(CamelModel):
    """Answers for one document: the two parties and each key term by field key."""

    party1: Party
    party2: Party
    terms: dict[FieldKey, FieldValue] = Field(default_factory=dict, max_length=50)


@cache
def documents() -> dict[str, DocumentSpec]:
    """The supported documents other than the Mutual NDA, by id."""
    data = json.loads((TEMPLATES_DIR / "fields.json").read_text())
    return {d["id"]: DocumentSpec.model_validate(d) for d in data["documents"]}


def document_names() -> dict[str, str]:
    """Every supported document, the Mutual NDA included, as id to name."""
    return {NDA_ID: NDA_NAME, **{id_: spec.name for id_, spec in documents().items()}}


def empty_document(company1: str = "", company2: str = "") -> DocumentFields:
    """Blank answers for a new document, optionally keeping the two company names already given."""
    return DocumentFields(party1=Party(company=company1), party2=Party(company=company2))


def is_answered(field: FieldSpec, value: str) -> bool:
    """A date must be YYYY-MM-DD; any other field just needs text."""
    value = value.strip()
    return bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}", value)) if field.type == "date" else bool(value)


def missing_document_fields(spec: DocumentSpec, fields: DocumentFields) -> list[str]:
    """Required answers still missing, worded for the user, in the order to ask for them."""
    role1, role2 = spec.parties
    missing = []
    if not fields.party1.company.strip():
        missing.append(f"the {role1}'s company name")
    if not fields.party2.company.strip():
        missing.append(f"the {role2}'s company name")
    missing += [f"the {f.label}" for f in spec.fields if f.required and not is_answered(f, fields.terms.get(f.key, ""))]
    return missing


@cache
def updates_model(document_id: str) -> type[BaseModel]:
    """Structured-output model for one document: each field null unless the user gave a new value."""
    spec = documents()[document_id]
    term_fields = {
        f.key: (str | None, Field(description=f"{f.label}: {f.help}" + (" Format YYYY-MM-DD." if f.type == "date" else "")))
        for f in spec.fields
    }
    return create_model(
        f"{document_id.title().replace('-', '')}Updates",
        party1=(PartyUpdate | None, Field(description=f"The {spec.parties[0]}")),
        party2=(PartyUpdate | None, Field(description=f"The {spec.parties[1]}")),
        **term_fields,
    )


def apply_document_updates(fields: DocumentFields, updates: BaseModel) -> DocumentFields:
    """Return a copy of the answers with every non-null update applied."""
    merged = fields.model_copy(deep=True)
    for key, value in updates.model_dump(exclude={"party1", "party2"}).items():
        if value is not None:
            merged.terms[key] = value
    merge_parties(merged, updates)
    return merged


@cache
def document_descriptions() -> dict[str, str]:
    """Each supported document's description from catalog.json, by id."""
    catalog = json.loads((TEMPLATES_DIR.parent / "catalog.json").read_text())
    by_template = {Path(t["filename"]).name: t["description"] for t in catalog["templates"]}
    return {
        NDA_ID: by_template["mutual-nda.md"],
        **{id_: by_template[spec.template] for id_, spec in documents().items()},
    }
