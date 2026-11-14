from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / 'data' / 'climate'
COUNTRIES = {'TUR': 'Türkiye', 'CHN': 'Çin', 'EGY': 'Mısır', 'USA': 'ABD'}
MODELS = ('ACCESS-CM2', 'GFDL-ESM4', 'MIROC6', 'MPI-ESM1-2-HR', 'MRI-ESM2-0')
SCENARIOS = ('ssp126', 'ssp245', 'ssp370')
EXPERIMENTS = ('historical', *SCENARIOS)
VARIANT = 'r1i1p1f1'
VERSION = '2.0'
CMR = 'https://cmr.earthdata.nasa.gov/search/'
THREDDS = 'https://ds.nccs.nasa.gov/thredds/'
SOURCES = {
    'merra2': {'short_name': 'M2TMNXSLV', 'version': '5.12.4', 'variable': 'T2M',
               'url': 'https://doi.org/10.5067/AP1B0BA5PD2K'},
    'nex': {'short_name': 'NEX-GDDP-CMIP6', 'version': VERSION, 'variable': 'tas',
            'url': 'https://doi.org/10.7917/OFSG3345'},
    'mask': {'short_name': 'CIESIN_SEDAC_GPWv4_NATIDEN_R11', 'version': '4.11',
             'url': 'https://search.earthdata.nasa.gov/search/granules?p=C3540929882-ESDIS'},
}


def years(experiment):
    return range(1995, 2015) if experiment == 'historical' else range(2015, 2101)
