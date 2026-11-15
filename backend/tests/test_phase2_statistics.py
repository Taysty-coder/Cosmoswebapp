"""Synthetic controls test scientific failure modes; not application data."""
import numpy as np
import pytest
from app.analysis.statistics import annual_trend, relationship
from app.analysis.service import load_analysis_config
from app.data.sources.base import load_sites

CONFIG = load_analysis_config()


def annual(values):
    return [{'year': 2001+i, 'mean': float(v), 'n_months': 12} for i, v in enumerate(values)]


def test_linear_slope_and_constant_controls():
    result = annual_trend(annual(np.arange(25)*.05), CONFIG['trend'])
    assert result['slope_per_decade'] == pytest.approx(.5)
    assert result['direction'] == 'increasing'
    result = annual_trend(annual(np.ones(25)), CONFIG['trend'])
    assert result['p_value'] == 1 and result['slope_per_decade'] == 0


def test_gap_is_not_compressed_into_adjacent_years():
    data = annual(np.arange(25))
    data[10]['n_months'] = 11
    result = annual_trend(data, CONFIG['trend'])
    assert result['reason'] == 'nonconsecutive_years'
    assert 'p_value' not in result
    assert annual_trend(data[:7], CONFIG['trend'])['status'] == 'insufficient_data'


def test_family_correction_and_interval_are_conservative():
    rng = np.random.default_rng(7)
    data = annual(np.arange(25)*.08+rng.normal(size=25))
    family = annual_trend(data, CONFIG['trend'])
    single = annual_trend(data, {**CONFIG['trend'], 'test_family_size': 1})
    planned_tests = len(load_sites()) * len(CONFIG['variables'])
    assert CONFIG['trend']['test_family_size'] == planned_tests
    assert family['p_value'] == pytest.approx(min(1., planned_tests * single['p_value']))
    assert family['ci_low'] <= single['ci_low'] <= single['ci_high'] <= family['ci_high']


def test_season_and_trend_alone_do_not_create_relationship():
    a = {(y, m): m*10.+(y-2001)*2 for y in range(2001, 2026) for m in range(1, 13)}
    b = {k: -2*v for k, v in a.items()}
    result = relationship(a, b, CONFIG['relationships'])
    assert result['reason'] == 'constant_residual'
    assert 'coefficient' not in result


def test_relationship_uses_exact_common_months_and_no_naive_p_value():
    rng = np.random.default_rng(9)
    a = {(y, m): float(rng.normal()) for y in range(2001, 2026) for m in range(1, 13)}
    b = {k: 2*v+10*k[1]+k[0] for k, v in a.items() if k != (2010, 5)}
    result = relationship(a, b, CONFIG['relationships'])
    assert result['coefficient'] == pytest.approx(1.)
    assert result['n_months'] == 299
    assert '2010-05' not in result['months']
    assert 'p_value' not in result and 'significant' not in result
    sparse = {k:v for k,v in b.items() if k[1] != 1}
    assert relationship(a, sparse, CONFIG['relationships'])['status'] == 'insufficient_data'
