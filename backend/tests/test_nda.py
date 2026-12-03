from app.nda import FieldUpdates, NdaFields, PartyUpdate, apply_updates, missing_fields

EMPTY = {
    "purpose": "",
    "effectiveDate": "",
    "mndaTerm": {"kind": "years", "years": None},
    "confidentialityTerm": {"kind": "years", "years": None},
    "governingLaw": "",
    "jurisdiction": "",
    "modifications": "",
    "party1": {"company": "", "name": "", "title": "", "noticeAddress": ""},
    "party2": {"company": "", "name": "", "title": "", "noticeAddress": ""},
}

NO_UPDATES = dict.fromkeys(FieldUpdates.model_fields)


def updates(**values) -> FieldUpdates:
    return FieldUpdates(**{**NO_UPDATES, **values})


def party(**values) -> PartyUpdate:
    return PartyUpdate(**{**dict.fromkeys(PartyUpdate.model_fields), **values})


def test_no_updates_keeps_fields():
    fields = NdaFields.model_validate({**EMPTY, "purpose": "Typed by hand"})
    assert apply_updates(fields, updates()) == fields


def test_applies_text_and_party_updates_without_touching_others():
    fields = NdaFields.model_validate(
        {**EMPTY, "party1": {**EMPTY["party1"], "company": "Acme", "name": "Jane"}}
    )
    merged = apply_updates(fields, updates(governing_law="Delaware", party1=party(title="CEO")))
    assert merged.governing_law == "Delaware"
    assert (merged.party1.company, merged.party1.name, merged.party1.title) == ("Acme", "Jane", "CEO")
    assert fields.governing_law == ""


def test_term_updates():
    fields = NdaFields.model_validate(EMPTY)
    merged = apply_updates(fields, updates(mnda_term_years=2, confidentiality_term_perpetual=True))
    assert merged.mnda_term.model_dump() == {"kind": "years", "years": 2}
    assert merged.confidentiality_term.kind == "perpetual"
    merged = apply_updates(merged, updates(mnda_term_until_terminated=True, confidentiality_term_years=3))
    assert merged.mnda_term.kind == "untilTerminated"
    assert merged.confidentiality_term.model_dump() == {"kind": "years", "years": 3}


def test_json_uses_camel_case():
    dumped = NdaFields.model_validate(EMPTY).model_dump(by_alias=True)
    assert dumped == EMPTY


COMPLETE = {
    **EMPTY,
    "purpose": "Evaluating a partnership",
    "effectiveDate": "2026-12-03",
    "mndaTerm": {"kind": "years", "years": 2},
    "confidentialityTerm": {"kind": "perpetual"},
    "governingLaw": "Delaware",
    "jurisdiction": "Wilmington, DE",
    "party1": {**EMPTY["party1"], "company": "Acme Inc"},
    "party2": {**EMPTY["party2"], "company": "Globex LLC"},
}


def test_missing_fields_lists_every_required_answer_in_order():
    assert missing_fields(NdaFields.model_validate(EMPTY)) == [
        "Party 1's company name",
        "Party 2's company name",
        "the purpose of sharing confidential information",
        "the effective date",
        "the MNDA term (a number of years, or until terminated)",
        "the term of confidentiality (a number of years, or in perpetuity)",
        "the governing law (US state)",
        "the jurisdiction (city or county and state of the courts)",
    ]


def test_missing_fields_empty_when_complete_without_optional_details():
    assert missing_fields(NdaFields.model_validate(COMPLETE)) == []


def test_missing_fields_rejects_invalid_date_and_years():
    fields = NdaFields.model_validate(
        {**COMPLETE, "effectiveDate": "tomorrow", "mndaTerm": {"kind": "years", "years": 0}}
    )
    assert missing_fields(fields) == ["the effective date", "the MNDA term (a number of years, or until terminated)"]
