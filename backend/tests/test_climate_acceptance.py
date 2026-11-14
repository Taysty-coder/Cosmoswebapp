"""Offline tests use explicitly synthetic data, never published as NASA results."""
import numpy as np
import pytest
import xarray as xr

from app.climate.audit import catalog_inventory
from app.climate.validate import InvalidClimateData, validate_nex


def synthetic_dataset():
    dates = xr.date_range('2000-01-01', '2000-12-31', freq='D')
    ds = xr.Dataset({'tas': (('time', 'lat', 'lon'), np.full((366, 2, 2), 280.))},
                    coords={'time': dates, 'lat': [39.125, 39.375], 'lon': [32.125, 32.375]})
    ds.attrs.update(activity='NEX-GDDP-CMIP6', version='2.0', cmip6_source_id='ACCESS-CM2',
                    scenario='historical', variant_label='r1i1p1f1', cmip6_license='CC-BY-SA 4.0')
    ds.tas.attrs.update(units='K', standard_name='air_temperature')
    return ds


def test_exact_v2_catalog_selection_and_missing_years():
    prefix = 'AMES/NEX/GDDP-CMIP6/ACCESS-CM2/historical/r1i1p1f1/tas/'
    names = ['tas_day_ACCESS-CM2_historical_r1i1p1f1_gn_2000.nc',
             'tas_day_ACCESS-CM2_historical_r1i1p1f1_gn_2000_v1.2.nc',
             'tas_day_ACCESS-CM2_historical_r1i1p1f1_gn_2000_v2.0.nc',
             'tasmax_day_ACCESS-CM2_historical_r1i1p1f1_gn_2001_v2.0.nc']
    xml = '<catalog>' + ''.join(f'<dataset urlPath="{prefix}{n}"/>' for n in names) + '</catalog>'
    result = catalog_inventory(xml, 'ACCESS-CM2', 'historical')
    assert len(result['files']) == 1
    assert result['files'][0]['year'] == 2000
    assert len(result['missing_years']) == 19


def test_duplicate_grid_is_not_silently_selected():
    xml = '<catalog>' + ''.join(
        f'<dataset urlPath="tas_day_ACCESS-CM2_historical_r1i1p1f1_{grid}_2000_v2.0.nc"/>'
        for grid in ('gn', 'gr')) + '</catalog>'
    with pytest.raises(ValueError, match='Duplicate'):
        catalog_inventory(xml, 'ACCESS-CM2', 'historical')


def test_real_metadata_contract_and_leap_year():
    result = validate_nex(synthetic_dataset(), 'ACCESS-CM2', 'historical', 2000)
    assert result['days'] == 366
    assert result['country_mean_validated'] is False
    assert result['license'] == 'CC-BY-SA 4.0'


@pytest.mark.parametrize('field,value', [('version', '1.2'), ('scenario', 'ssp245'),
                                       ('cmip6_source_id', 'MIROC6'), ('variant_label', 'r2i1p1f1')])
def test_reject_wrong_identity(field, value):
    ds = synthetic_dataset()
    ds.attrs[field] = value
    with pytest.raises(InvalidClimateData, match='Metadata mismatch'):
        validate_nex(ds, 'ACCESS-CM2', 'historical', 2000)


@pytest.mark.parametrize('mode', ['missing', 'duplicate', 'reversed'])
def test_reject_broken_calendar(mode):
    ds = synthetic_dataset()
    if mode == 'missing':
        ds = ds.isel(time=slice(1, None))
    elif mode == 'duplicate':
        ds = ds.assign_coords(time=list(ds.time.values[:-1]) + [ds.time.values[-2]])
    else:
        ds = ds.isel(time=slice(None, None, -1))
    with pytest.raises(InvalidClimateData, match='dates'):
        validate_nex(ds, 'ACCESS-CM2', 'historical', 2000)


def test_reject_invalid_units_and_missing_values():
    ds = synthetic_dataset()
    ds.tas.attrs['units'] = 'C'
    with pytest.raises(InvalidClimateData, match='Kelvin'):
        validate_nex(ds, 'ACCESS-CM2', 'historical', 2000)
    ds.tas.attrs['units'] = 'K'
    ds.tas.values[:] = np.nan
    with pytest.raises(InvalidClimateData, match='No valid'):
        validate_nex(ds, 'ACCESS-CM2', 'historical', 2000)
