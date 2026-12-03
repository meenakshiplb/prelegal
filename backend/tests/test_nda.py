from app.nda import FieldUpdates, NdaFields, PartyUpdate, apply_updates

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
