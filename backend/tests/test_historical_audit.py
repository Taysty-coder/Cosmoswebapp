from dataclasses import replace

import pytest

from app.data.audit import reconcile
from app.data.quality import build_report
from app.data.sources.base import RawStore, Row, SourceError, SourceRequest, load_config
from app.data.sources.power import PowerSource


def test_tampered_cache_is_rejected(tmp_path):
    store = RawStore(tmp_path)
    request = SourceRequest('power', 'site', 'monthly', 'https://example.org')
    store.save(request, b'{}', 200)
    body, _ = store._paths(request)
    body.write_bytes(b'{"changed":true}')
    with pytest.raises(SourceError, match='bütünlüğü'):
        store.load(request)


def test_cache_request_identity_is_checked(tmp_path):
    store = RawStore(tmp_path)
    request = SourceRequest('power', 'site', 'monthly', 'https://example.org', {'latitude': 1})
    store.save(request, b'{}', 200)
    with pytest.raises(SourceError):
        store.load(replace(request, params={'latitude': 2}))


def test_cached_payload_is_revalidated(tmp_path):
    config = load_config()['power']
    store = RawStore(tmp_path)
    source = PowerSource(config, store, offline=True)
    request = source.request({'id': 'site', 'longitude': 1, 'latitude': 2}, 2001, 2025)
    store.save(request, b'{}', 200)
    try:
        with pytest.raises(SourceError):
            source.fetch(request)
    finally:
        source.client.close()


def test_common_months_exclude_internal_gaps_and_invalid_values():
    config = load_config()
    config['modis']['period'] = {'start_year': 2020, 'end_year': 2020}
    rows = []
    for variable in ('T2M', 'PRECTOTCORR', 'NDVI', 'EVI'):
        unit = config['power']['parameters'][variable]['unit'] if variable in config['power']['parameters'] else 'birimsiz'
        source = config['power' if variable in ('T2M', 'PRECTOTCORR') else 'modis']['source_label']
        for month in (1, 2, 3):
            rows.append(Row('site', 2020, month, variable,
                            float('inf') if variable == 'NDVI' and month == 2 else 1., unit, source, None, 'ok'))
    report = build_report(rows, [{'id': 'site'}], config, 2020, 2020)
    assert report['common_period']['valid_months'] == ['2020-01', '2020-03']
    assert report['common_period']['n_valid_months'] == 2


def test_reconciliation_detects_changed_missing_and_extra_rows():
    row = Row('site', 2020, 1, 'T2M', 1., 'C', 'source', None, 'ok')
    result = reconcile([row, replace(row, month=2)], [replace(row, value=2.), replace(row, month=3)])
    assert len(result['different']) == len(result['raw_only']) == len(result['table_only']) == 1


@pytest.mark.parametrize('change', [{'unit': 'K'}, {'source': 'unknown'}, {'flag': 'low_quality'}])
def test_wrong_metadata_does_not_count_as_valid_coverage(change):
    config = load_config()
    row = Row('site', 2020, 1, 'T2M', 1., 'C', config['power']['source_label'], None, 'ok')
    report = build_report([replace(row, **change)], [{'id': 'site'}], config, 2020, 2020)
    assert report['coverage'][0]['valid_months'] == 0
