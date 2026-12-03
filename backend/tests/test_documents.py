import re

import pytest

from app.documents import (
    TEMPLATES_DIR,
    DocumentFields,
    apply_document_updates,
    document_descriptions,
    document_names,
    documents,
    empty_document,
    missing_document_fields,
    updates_model,
)
from app.nda import Party

CATALOG_TEMPLATES = {
    "ai-addendum.md", "business-associate-agreement.md", "cloud-service-agreement.md",
    "data-processing-agreement.md", "design-partner-agreement.md", "partnership-agreement.md",
    "pilot-agreement.md", "professional-services-agreement.md", "service-level-agreement.md",
    "software-license-agreement.md",
}


def test_every_non_nda_catalog_template_is_supported():
    assert {spec.template for spec in documents().values()} == CATALOG_TEMPLATES


@pytest.mark.parametrize("doc_id", sorted(documents()))
def test_every_term_a_template_uses_has_a_field(doc_id):
    spec = documents()[doc_id]
    known = {f.label for f in spec.fields} | set(spec.parties) | {"Notice Address"}
    raw = (TEMPLATES_DIR / spec.template).read_text()
    terms = {re.sub(r"[’']s$", "", t) for t in re.findall(r'<span class="[a-z]+_link">([^<]+)</span>', raw)}
    uncovered = {t for t in terms if not ({t, t + "s", t.removesuffix("s")} & known)}
    assert uncovered == set()


@pytest.mark.parametrize("doc_id", sorted(documents()))
def test_field_keys_are_unique(doc_id):
    keys = [f.key for f in documents()[doc_id].fields]
    assert len(keys) == len(set(keys))


def test_missing_document_fields_lists_parties_then_required_terms():
    spec = documents()["pilot-agreement"]
    assert missing_document_fields(spec, empty_document()) == [
        "the Provider's company name",
        "the Customer's company name",
        "the Effective Date",
        "the Pilot Period",
        "the General Cap Amount",
        "the Governing Law",
        "the Chosen Courts",
    ]


def test_missing_document_fields_checks_dates_and_ignores_optional_fields():
    spec = documents()["pilot-agreement"]
    fields = DocumentFields(
        party1=Party(company="Acme"),
        party2=Party(company="Globex"),
        terms={"effectiveDate": "next week", "pilotPeriod": "60 days", "generalCapAmount": "$10,000",
               "governingLaw": "Delaware", "chosenCourts": "Wilmington, DE"},
    )
    assert missing_document_fields(spec, fields) == ["the Effective Date"]
    fields.terms["effectiveDate"] = "2027-01-01"
    assert missing_document_fields(spec, fields) == []


def test_empty_document_keeps_given_company_names():
    fresh = empty_document("Acme", "Globex")
    assert (fresh.party1.company, fresh.party1.name, fresh.party2.company, fresh.terms) == ("Acme", "", "Globex", {})


def test_every_document_has_a_catalog_description():
    assert set(document_descriptions()) == set(document_names())
    assert all(document_descriptions().values())


@pytest.mark.parametrize("doc_id", sorted(documents()))
def test_updates_model_accepts_no_changes_for_every_document(doc_id):
    model = updates_model(doc_id)
    merged = apply_document_updates(empty_document("A", "B"), model(**dict.fromkeys(model.model_fields)))
    assert merged == empty_document("A", "B")


def test_updates_model_has_one_nullable_field_per_term_plus_parties():
    model = updates_model("service-level-agreement")
    keys = set(model.model_fields)
    assert keys == {"party1", "party2"} | {f.key for f in documents()["service-level-agreement"].fields}


def test_apply_document_updates_merges_only_non_null_values():
    model = updates_model("pilot-agreement")
    update = model(**{**dict.fromkeys(model.model_fields), "pilotPeriod": "60 days",
                      "party1": {"company": None, "name": "Jane", "title": None, "notice_address": None}})
    fields = DocumentFields(party1=Party(company="Acme"), party2=Party(), terms={"fees": "None"})
    merged = apply_document_updates(fields, update)
    assert merged.terms == {"fees": "None", "pilotPeriod": "60 days"}
    assert (merged.party1.company, merged.party1.name) == ("Acme", "Jane")
    assert fields.terms == {"fees": "None"}


def test_document_fields_json_uses_camel_case():
    fields = DocumentFields(party1=Party(notice_address="a@b.test"), party2=Party(), terms={"orderDate": "2027-01-01"})
    dumped = fields.model_dump(by_alias=True)
    assert dumped["party1"]["noticeAddress"] == "a@b.test"
    assert dumped["terms"] == {"orderDate": "2027-01-01"}
