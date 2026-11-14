"""Acceptance checks for actual NEX files, not filename-based assertions."""
import numpy as np
import xarray as xr

from .config import VARIANT


class InvalidClimateData(ValueError):
    pass


def validate_nex(ds, model, experiment, year):
    expected = {'activity': 'NEX-GDDP-CMIP6', 'version': '2.0',
                'cmip6_source_id': model, 'scenario': experiment, 'variant_label': VARIANT}
    for key, value in expected.items():
        if ds.attrs.get(key) != value:
            raise InvalidClimateData(f'Metadata mismatch: {key}')
    if 'tas' not in ds or set(ds.tas.dims) != {'time', 'lat', 'lon'}:
        raise InvalidClimateData('Expected tas(time, lat, lon)')
    if ds.tas.attrs.get('units') != 'K' or ds.tas.attrs.get('standard_name') != 'air_temperature':
        raise InvalidClimateData('Expected near-surface air temperature in Kelvin')
    for coord in ('lat', 'lon'):
        values = ds[coord].values
        if len(values) < 2 or not np.allclose(np.diff(values), .25):
            raise InvalidClimateData(f'Expected increasing 0.25 degree {coord}')
    calendar = ds.time.encoding.get('calendar', 'standard')
    expected_dates = xr.date_range(f'{year}-01-01', f'{year}-12-31', freq='D', calendar=calendar,
                                   use_cftime=True)
    actual_dates = list(zip(ds.time.dt.year.values.tolist(), ds.time.dt.month.values.tolist(),
                            ds.time.dt.day.values.tolist()))
    if actual_dates != [(d.year, d.month, d.day) for d in expected_dates]:
        raise InvalidClimateData('Missing, duplicate or out-of-order dates')
    values = ds.tas.values
    valid = np.isfinite(values)
    if not valid.any() or (values[valid] < 150).any() or (values[valid] > 350).any():
        raise InvalidClimateData('No valid temperature or unphysical Kelvin values')
    if not ds.attrs.get('cmip6_license'):
        raise InvalidClimateData('Missing file license')
    # NCSS can return a padded bounding box; report actual coordinates.
    return {'model': model, 'experiment': experiment, 'year': year, 'version': '2.0',
            'days': len(actual_dates), 'calendar': calendar, 'unit': 'K',
            'shape': dict(ds.sizes), 'valid_fraction': float(valid.mean()),
            'lat_extent': [float(ds.lat.min()), float(ds.lat.max())],
            'lon_extent': [float(ds.lon.min()), float(ds.lon.max())],
            'license': ds.attrs['cmip6_license'],
            'cell_methods': ds.tas.attrs.get('cell_methods'),
            'variable_comment': ds.tas.attrs.get('comment'),
            'warning': 'tas is derived from downscaled tasmax and tasmin; inherited cell_methods may say maximum.',
            'country_mean_validated': False}
