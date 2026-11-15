import json
from types import SimpleNamespace

from app.analysis.statistics import relationship
from app.analysis.service import load_analysis_config
from app.chat.findings import relationship_finding, public
from app.chat.models import Finding
from app.data import backfill
from app.data.sources.base import Row, CleanResult, DownloadResult, SourceError
from app.data.store import read_rows, write_rows


def test_relationship_evidence_has_period_source_and_no_inference_claim():
    item = {'id': 'relationship:site:T2M:NDVI', 'status': 'ok', 'variables': ['T2M', 'NDVI'],
            'coefficient': -.12345, 'n_months': 82, 'period': {'start': '2019-02', 'end': '2025-12'},
            'sources': ['NASA POWER', 'MODIS'], 'spatial_support': 'different', 'months': ['2019-02']}
    result = relationship_finding({'id': 'site', 'name': 'Alan'}, item)
    Finding.model_validate(public(result))
    assert '−0,123' in result['summary'] and '82' in result['summary']
    assert '2019-02–2025-12' in result['summary'] and 'MODIS' in result['summary']
    assert 'hesaplanmadı' in result['summary'] and 'nedensellik' in result['summary']
    assert 'months' not in result and 'p_value' not in result
    missing = relationship_finding({'id': 'site', 'name': 'Alan'},
        {**item, 'status': 'insufficient_data', 'message': 'Eksik aylar.'})
    assert 'r =' not in missing['summary']


def test_sparse_calendar_month_is_identified_even_with_many_observations():
    a = {(y,m): float(y+m) for y in range(2001,2026) for m in range(2,13)}
    result = relationship(a, a, load_analysis_config()['relationships'])
    assert result['n_months'] == 275
    assert result['underrepresented_calendar_months'] == [1]
    assert result['period'] == {'start': '2001-02', 'end': '2025-12'}
    assert 'coefficient' not in result


def test_backfill_retains_staged_rows_and_continues_after_site_failure(tmp_path, monkeypatch):
    old = Row('a', 2001, 1, 'NDVI', .5, 'birimsiz', 'test', 1., 'ok')
    staged = tmp_path/'ndvi-history'/'staged.sqlite'
    write_rows(staged, [old])
    live = tmp_path/'clean.sqlite'
    live.write_bytes(b'live database must remain untouched')
    class FakeSource:
        def __init__(self, *args):
            self.client = SimpleNamespace(close=lambda: None)
        def download(self, site, *args):
            return DownloadResult(payloads=[site])
        def clean(self, site, *args):
            if site['id'] == 'a':
                raise SourceError('bad quality band')
            return CleanResult(rows=[Row('b', 2002, 1, 'NDVI', .6, 'birimsiz', 'test', 1., 'ok')])
    monkeypatch.setattr(backfill, 'DATA_DIR', tmp_path)
    monkeypatch.setattr(backfill, 'load_sites', lambda: [{'id':'a'}, {'id':'b'}])
    monkeypatch.setattr(backfill, 'ModisSource', FakeSource)
    backfill.main()
    assert {r.site for r in read_rows(staged)} == {'a', 'b'}
    state = json.loads((staged.parent/'status.json').read_text())
    assert state['state'] == 'partial' and state['publication_allowed'] is False
    assert live.read_bytes() == b'live database must remain untouched'
