"""NASA POWER aylık nokta API'si (T2M, PRECTOTCORR).

İlk gerçek yanıttan doğrulananlar (v2.10.0): veri `properties.parameter.<AD>` altında,
anahtarlar YYYY01–YYYY12; YYYY13 yıllık ortalamadır ve aylık gözlem değildir;
eksik değer `header.fill_value` (-999.0); birimler `parameters.<AD>.units` (C, mm/day).
"""
import math

from .base import CleanResult, DownloadResult, HttpSource, Row, SourceError, SourceRequest

ANNUAL_KEY = 13


class PowerSource(HttpSource):
    name = 'power'

    def request(self, site: dict, start_year: int, end_year: int) -> SourceRequest:
        return SourceRequest(
            source=self.name, site_id=site['id'], key=f'monthly_{start_year}_{end_year}',
            url=self.config['base_url'],
            params={'parameters': ','.join(self.config['parameters']), 'community': self.config['community'],
                    'longitude': site['longitude'], 'latitude': site['latitude'], 'format': 'JSON',
                    'start': start_year, 'end': end_year})

    def validate(self, request: SourceRequest, payload) -> None:
        try:
            series = payload['properties']['parameter']
            fill = payload['header']['fill_value']
            units = payload['parameters']
        except (KeyError, TypeError) as exc:
            raise SourceError(f'{request.key}: POWER yanıtı beklenen yapıda değil.') from exc
        if not isinstance(fill, (int, float)):
            raise SourceError(f'{request.key}: eksik değer işareti okunamadı.')
        for name, expected in self.config['parameters'].items():
            if not isinstance(series.get(name), dict) or not series[name]:
                raise SourceError(f'{request.key}: {name} parametresi yanıtta yok.')
            unit = (units.get(name) or {}).get('units')
            if unit != expected['unit']:
                # Birim değiştiyse sessizce devam edilmez.
                raise SourceError(f'{request.key}: {name} birimi {unit!r}, beklenen {expected["unit"]!r}.')

    def download(self, site: dict, start_year: int, end_year: int) -> DownloadResult:
        result = DownloadResult()
        request = self.request(site, start_year, end_year)
        try:
            result.payloads.append(self.fetch(request))
        except SourceError as exc:
            result.failures.append({'source': self.name, 'site': site['id'], 'request': request.key, 'error': str(exc)})
        return result

    def clean(self, site: dict, payloads: list[dict], start_year: int, end_year: int) -> CleanResult:
        result = CleanResult(details={'annual_keys_skipped': 0})
        for payload in payloads:
            fill = payload['header']['fill_value']
            for name in self.config['parameters']:
                unit = payload['parameters'][name]['units']
                for key, raw in payload['properties']['parameter'][name].items():
                    if len(key) != 6 or not key.isdigit():
                        raise SourceError(f'POWER zaman anahtarı tanınmadı: {key!r}.')
                    year, month = int(key[:4]), int(key[4:])
                    if month == ANNUAL_KEY:
                        result.details['annual_keys_skipped'] += 1
                        continue
                    if not 1 <= month <= 12:
                        raise SourceError(f'POWER zaman anahtarı tanınmadı: {key!r}.')
                    if not start_year <= year <= end_year:
                        continue
                    missing = raw is None or raw == fill or (isinstance(raw, float) and not math.isfinite(raw))
                    result.rows.append(Row(site['id'], year, month, name, None if missing else float(raw), unit,
                                           self.config['source_label'], None, 'missing' if missing else 'ok'))
        return result
