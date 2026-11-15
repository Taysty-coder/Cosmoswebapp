"""Faz 5 testleri: ASTRA araçları, bulgular, vaka taraması. Yapay veriyle çalışır; ağa çıkmaz."""
import json

import pytest

from app.analysis.service import find_cases
from app.chat.findings import number, percent
from app.chat.models import Finding, ShowAnalysis
from app.chat.tools import MAX_SUGGESTIONS, ToolSession, tool_definitions
from app.data.store import DB_NAME, write_rows
from app.llm.base import ToolCall
from test_analysis import CONFIG, SITES, analysis_for, site_rows

A, B, C = (site['id'] for site in SITES[:3])


@pytest.fixture
def table(tmp_path):
    rows = [row for site in SITES[:2] for series in site_rows(site['id']).values() for row in series]
    write_rows(tmp_path / DB_NAME, rows)
    return tmp_path


def call(session: ToolSession, name: str, **arguments) -> dict:
    return session.handle(ToolCall(name, arguments))


# --- Biçimlendirme ----------------------------------------------------------------

def test_numbers_use_turkish_format_and_explicit_sign():
    assert number(0.6649, 2, signed=True) == '+0,66'
    assert number(-0.0241, 3, signed=True) == '−0,024'
    assert number(-0.0001, 2, signed=True) == '0,00'  # eksi sıfır yazılmaz
    assert percent(0.2433) == '%24,3'


# --- Araç tanımları ve girdi doğrulama -------------------------------------------

def test_tool_definitions_only_offer_known_sites_and_no_code_tools():
    definitions = {tool['name']: tool for tool in tool_definitions()}
    assert set(definitions) == {'get_site_analysis', 'compare_sites', 'find_cases', 'suggest_analysis', 'compare_emissions',
                                'reduction_scenario', 'get_projection', 'get_site_outlook'}
    site_enum = definitions['get_site_analysis']['parameters_json_schema']['properties']['site']['enum']
    assert site_enum == [site['id'] for site in SITES]


@pytest.mark.parametrize('name,arguments', [
    ('run_code', {'code': 'print(1)'}),
    ('run_sql', {'query': 'DROP TABLE monthly'}),
    ('get_site_analysis', {}),
    ('get_site_analysis', {'site': 'bilinmeyen-alan'}),
    ('get_site_analysis', {'site': A, 'sql': 'x'}),
    ('get_site_analysis', {'site': '../etc/passwd'}),
    ('compare_sites', {'site_a': A, 'site_b': A}),
    ('compare_sites', {'site_a': A, 'site_b': 'yok'}),
    ('find_cases', {'threshold': 0.01}),
    ('suggest_analysis', {'site': A, 'compare_site': A}),
    ('suggest_analysis', {'site': A, 'variable': 'LST'}),
    ('suggest_analysis', {'site': A, 'reason': 'Sıcaklık 2 kat arttı.'}),
    ('suggest_analysis', {'site': A, 'action': 'run_code'}),
])
def test_invalid_tool_calls_are_rejected_without_side_effects(table, name, arguments):
    session = ToolSession(table)
    assert call(session, name, **arguments)['status'] == 'rejected'
    assert session.commands == [] and session.findings == {} and session.sources() == []


def test_missing_data_is_reported_not_invented(tmp_path):
    session = ToolSession(tmp_path / 'empty')
    result = call(session, 'get_site_analysis', site=A)
    assert result['status'] == 'error' and result['code'] == 'data_unavailable'
    assert session.findings == {} and session.sources() == []


# --- Analiz araçları --------------------------------------------------------------

def test_site_analysis_returns_identified_findings_whose_numbers_match_the_analysis(table):
    session = ToolSession(table)
    result = call(session, 'get_site_analysis', site=A)
    json.dumps(result)  # Gemini'ye gidecek yanıt JSON'a çevrilebilmeli
    findings = {finding['id']: finding for finding in result['findings']}
    assert len(findings) == 11 and 'points' not in json.dumps(result)

    expected = analysis_for(0)['variables']['T2M']['trend']
    trend = findings[f'trend:{A}:T2M']
    assert trend['value'] == expected['slope_per_decade']
    assert (trend['ci_low'], trend['ci_high']) == (expected['ci_low'], expected['ci_high'])
    assert number(expected['slope_per_decade'], 2, signed=True) in trend['summary']
    assert '°C/10 yıl' in trend['summary'] and '2001–2025' in trend['summary'] and '25 yıl' in trend['summary']

    ndvi = findings[f'trend:{A}:NDVI']
    assert ndvi['status'] == 'insufficient_data' and 'value' not in ndvi
    assert ndvi['summary'].startswith('Veri yetersiz')

    rate = findings[f'rate:{A}:high_temperature']
    assert f'{rate["n_flagged"]}/{rate["n_months"]} ay' in rate['summary']
    assert result['coverage']['T2M']['data_kind'] == 'reanalysis'
    assert any('yeniden analiz' in note for note in result['notes'])
    assert [source['kind'] for source in session.sources()] == ['nasa', 'nasa']


def test_comparison_findings_cite_both_sides_and_have_no_similarity_score(table):
    session = ToolSession(table)
    result = call(session, 'compare_sites', site_a=A, site_b=B)
    assert result['status'] == 'ok' and len(result['findings']) == 7
    text = json.dumps(result, ensure_ascii=False).lower()
    assert 'similarity' not in text and 'benzerlik puanı hesaplanmaz' in text
    trend = result['findings'][0]
    assert trend['id'] == f'compare:{A}:{B}:T2M_trend' and trend['kind'] == 'comparison'
    assert trend['evidence'] == [f'trend:{A}:T2M', f'trend:{B}:T2M']
    assert all(evidence in session.findings for evidence in trend['evidence'])
    assert 'güven aralıkları' in trend['summary']
    for finding in session.public_findings():
        Finding.model_validate(finding)


def test_site_without_rows_yields_insufficient_findings_only(table):
    session = ToolSession(table)
    result = call(session, 'get_site_analysis', site=C)
    assert result['status'] == 'ok'
    assert all(f['status'] == 'insufficient_data' and 'value' not in f for f in result['findings'])


# --- Vaka taraması ----------------------------------------------------------------

def test_cases_classify_opposite_separate_and_same_trends():
    warming, more_warming, cooling = analysis_for(0, 0.05), analysis_for(1, 0.25), analysis_for(2, -0.05)
    result = find_cases([warming, more_warming, cooling], CONFIG)
    patterns = {case['id']: case['pattern'] for case in result['cases'] if case['key'] == 'T2M_trend'}
    assert patterns == {
        f'case:{A}:{C}:T2M_trend': 'opposite_direction',
        f'case:{B}:{C}:T2M_trend': 'opposite_direction',
        f'case:{A}:{B}:T2M_trend': 'intervals_separate',
    }
    assert result['pairs_screened'] == 3 and result['sites_screened'] == 3
    # NDVI yarım: üç çiftte NDVI eğilimi ve düşük NDVI oranı değerlendirilemez.
    assert result['features_skipped_insufficient_data'] == 6
    assert result['features_evaluated'] + result['features_skipped_insufficient_data'] == 21
    assert 'score' not in json.dumps(result)


def test_same_direction_is_a_similar_case_and_site_is_never_paired_with_itself():
    result = find_cases([analysis_for(0, 0.05), analysis_for(1, 0.05)], CONFIG)
    trend = next(case for case in result['cases'] if case['key'] == 'T2M_trend')
    assert trend['kind'] == 'similar' and trend['pattern'] == 'same_direction'
    assert trend['site_a']['id'] != trend['site_b']['id'] and result['pairs_screened'] == 1
    assert find_cases([analysis_for(0)], CONFIG)['cases'] == []


def test_rate_gap_uses_the_configured_threshold():
    a, b = analysis_for(0, 0.0), analysis_for(1, 0.25)
    limit = CONFIG['cases']['min_recent_rate_difference']
    gaps = [case for case in find_cases([a, b], CONFIG)['cases'] if case['pattern'] == 'rate_gap']
    assert gaps and all(abs(case['recent_difference_a_minus_b']) >= limit for case in gaps)
    strict = {**CONFIG, 'cases': {**CONFIG['cases'], 'min_recent_rate_difference': 1.1}}
    assert not [case for case in find_cases([a, b], strict)['cases'] if case['pattern'] == 'rate_gap']


def test_find_cases_tool_screens_all_sites_and_limits_each_kind(table):
    session = ToolSession(table)
    result = call(session, 'find_cases')
    assert result['status'] == 'ok' and result['sites_screened'] == len(SITES)
    assert result['pairs_screened'] == len(SITES) * (len(SITES) - 1) // 2
    assert len(result['cases']) <= 2 * CONFIG['cases']['max_cases_per_kind']
    for case in result['cases']:
        assert case['kind'] == 'case' and case['id'] in session.findings
        assert all(evidence in session.findings for evidence in case['evidence'])


# --- Öneri kartları ---------------------------------------------------------------

def test_suggestions_become_validated_commands_with_backend_labels(table):
    session = ToolSession(table)
    single = call(session, 'suggest_analysis', site=A, variable='PRECTOTCORR', reason='Yağış eğilimine bakalım.')
    again = call(session, 'suggest_analysis', site=A, variable='PRECTOTCORR')
    pair = call(session, 'suggest_analysis', site=A, compare_site=B)
    assert single['status'] == again['status'] == pair['status'] == 'recorded' and single['executed'] is False
    assert len(session.commands) == 2  # aynı öneri iki kez eklenmez
    for command in session.commands:
        ShowAnalysis.model_validate(command)
    first, second = session.commands
    assert first == {'action': 'show_analysis', 'site': A, 'compareSite': None, 'variable': 'PRECTOTCORR',
                     'label': f'{SITES[0]["name"]} alanını incele · Yağış', 'reason': 'Yağış eğilimine bakalım.'}
    assert second['compareSite'] == B and SITES[1]['name'] in second['label']
    assert session.sources() == []  # öneri veri okumaz


def test_suggestions_are_capped(table):
    session = ToolSession(table)
    variables = [None, 'T2M', 'PRECTOTCORR', 'NDVI']
    results = [call(session, 'suggest_analysis', site=A, **({'variable': v} if v else {})) for v in variables]
    results.append(call(session, 'suggest_analysis', site=B))
    assert [r['status'] for r in results] == ['recorded'] * MAX_SUGGESTIONS + ['rejected']
    assert len(session.commands) == MAX_SUGGESTIONS
