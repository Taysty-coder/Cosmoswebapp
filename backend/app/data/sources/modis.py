"""MODIS Terra MOD13Q1 (ORNL DAAC TESViS REST API): NDVI, EVI ve kalite bantları.

Belgeden doğrulananlar: `/{product}/subset` istek başına en çok 10 MODIS tarihi kabul eder;
tarih biçimi AYYYYDDD; `band` verilmezse tüm bantlar döner; değerler ham tam sayıdır
(NDVI/EVI ölçek 0.0001, dolgu -3000). pixel_reliability: -1 veri yok, 0 iyi, 1 sınırda,
2 kar/buz, 3 bulutlu. VI_Quality bit 0–1: 00 iyi, 01 diğer QA'ya bak, 10 bulut, 11 üretilmedi.
"""
from collections import defaultdict
from datetime import date, timedelta

from .base import CleanResult, DownloadResult, HttpSource, Row, SourceError, SourceRequest

JSON_HEADERS = {'Accept': 'application/json'}


def parse_modis_date(text: str) -> date:
    if len(text) != 8 or text[0] != 'A' or not text[1:].isdigit():
        raise SourceError(f'MODIS tarihi tanınmadı: {text!r}.')
    return date(int(text[1:5]), 1, 1) + timedelta(days=int(text[5:]) - 1)


class ModisSource(HttpSource):
    name = 'modis'

    def _base(self) -> str:
        return f"{self.config['base_url']}/{self.config['product']}"

    def dates_request(self, site: dict) -> SourceRequest:
        return SourceRequest(self.name, site['id'], 'dates', f'{self._base()}/dates',
                             {'latitude': site['latitude'], 'longitude': site['longitude']}, JSON_HEADERS)

    def subset_request(self, site: dict, first: str, last: str) -> SourceRequest:
        return SourceRequest(self.name, site['id'], f'subset_{first}_{last}', f'{self._base()}/subset',
                             {'latitude': site['latitude'], 'longitude': site['longitude'],
                              'startDate': first, 'endDate': last,
                              'kmAboveBelow': self.config['km_above_below'],
                              'kmLeftRight': self.config['km_left_right']}, JSON_HEADERS)

    def validate(self, request: SourceRequest, payload) -> None:
        if request.key == 'dates':
            dates = payload.get('dates') if isinstance(payload, dict) else None
            if not isinstance(dates, list) or not dates or not all(
                    isinstance(item, dict) and isinstance(item.get('modis_date'), str) for item in dates):
                raise SourceError('dates: MODIS tarih listesi beklenen yapıda değil.')
            return
        subset = payload.get('subset') if isinstance(payload, dict) else None
        if not isinstance(subset, list) or not subset:
            raise SourceError(f'{request.key}: MODIS yanıtında alt küme yok.')
        try:
            cells = int(payload['nrows']) * int(payload['ncols'])
        except (KeyError, TypeError, ValueError) as exc:
            raise SourceError(f'{request.key}: MODIS yanıtında pencere boyutu yok.') from exc
        for item in subset:
            if not isinstance(item, dict) or not isinstance(item.get('band'), str) \
                    or not isinstance(item.get('modis_date'), str) or not isinstance(item.get('data'), list) \
                    or len(item['data']) != cells:
                raise SourceError(f'{request.key}: MODIS alt küme kaydı beklenen yapıda değil.')

    def download(self, site: dict, start_year: int, end_year: int) -> DownloadResult:
        result = DownloadResult()

        def fail(request: SourceRequest, exc: Exception) -> None:
            result.failures.append({'source': self.name, 'site': site['id'], 'request': request.key, 'error': str(exc)})

        request = self.dates_request(site)
        try:
            listing = self.fetch(request)
        except SourceError as exc:
            fail(request, exc)
            return result
        dates = sorted(item['modis_date'] for item in listing['dates']
                       if start_year <= parse_modis_date(item['modis_date']).year <= end_year)
        size = self.config['max_dates_per_request']
        period = self.config.get('period', {'start_year': start_year, 'end_year': end_year})
        # Parça sınırları en eskiden hesaplanır (önbellek anahtarları sabit kalsın), ama istekler
        # yeniden eskiye gider: indirme yarıda kesilirse elde kesintisiz bir son dönem kalır.
        for index in reversed(range(0, len(dates), size)):
            chunk = dates[index:index + size]
            if (parse_modis_date(chunk[-1]).year < period['start_year']
                    or parse_modis_date(chunk[0]).year > period['end_year']):
                continue
            request = self.subset_request(site, chunk[0], chunk[-1])
            try:
                cached = self.store.load(request) is not None
                if not cached and not self.offline:
                    print(f'[modis] {site["id"]}: indiriliyor {request.key}', flush=True)
                result.payloads.append(self.fetch(request))
                if not cached:
                    print(f'[modis] {site["id"]}: kaydedildi {request.key}', flush=True)
            except SourceError as exc:
                fail(request, exc)  # bir parçanın hatası diğer parçaları durdurmaz
                print(f'[modis] {site["id"]}: {exc}', flush=True)
        return result

    def composite(self, bands: dict[str, list], band: str) -> tuple[float | None, float]:
        """Tek kompozit için (ölçeklenmiş ortalama ya da None, geçerli piksel oranı)."""
        cfg = self.config
        values = bands.get(band)
        reliability = bands.get(cfg['reliability_band'])
        vi_quality = bands.get(cfg['vi_quality_band'])
        # Kalite bantları olmadan değer üretilmez: filtreleme zorunludur.
        if not values or reliability is None or vi_quality is None:
            return None, 0.0
        low, high = cfg['valid_range']
        good = [int(v) for v, r, q in zip(values, reliability, vi_quality)
                if int(r) in cfg['accepted_pixel_reliability']
                and (int(q) & 0b11) in cfg['accepted_vi_quality_bits_0_1']
                and int(v) != cfg['fill_value'] and low <= int(v) <= high]
        fraction = len(good) / len(values)
        if not good or fraction < cfg['min_valid_fraction']:
            return None, fraction
        return sum(good) / len(good) * cfg['scale_factor'], fraction

    def clean(self, site: dict, payloads: list[dict], start_year: int, end_year: int) -> CleanResult:
        period = self.config.get('period', {'start_year': start_year, 'end_year': end_year})
        start_year = max(start_year, period['start_year'])
        end_year = min(end_year, period['end_year'])
        result = CleanResult(details={'composites': 0, 'rejected_composites': []})
        by_date: dict[str, dict[str, dict]] = defaultdict(dict)
        for payload in payloads:
            for item in payload['subset']:
                known = by_date[item['modis_date']].get(item['band'])
                if known is not None:
                    result.duplicates += 1
                    # Aynı tarih ve bant iki kez geldiyse daha yeni işlenmiş olan tutulur.
                    if str(item.get('proc_date', '')) <= str(known.get('proc_date', '')):
                        continue
                by_date[item['modis_date']][item['band']] = item

        months: dict[tuple[int, int, str], list[tuple[float | None, float]]] = defaultdict(list)
        for modis_date in sorted(by_date):
            day = parse_modis_date(modis_date)
            if not start_year <= day.year <= end_year:
                continue
            result.details['composites'] += 1
            bands = {name: item['data'] for name, item in by_date[modis_date].items()}
            for variable, band in self.config['bands'].items():
                if band not in bands:
                    continue
                value, fraction = self.composite(bands, band)
                months[(day.year, day.month, variable)].append((value, fraction))
                if value is None:
                    result.details['rejected_composites'].append(
                        {'date': day.isoformat(), 'variable': variable, 'valid_fraction': round(fraction, 3)})

        for (year, month, variable), composites in sorted(months.items()):
            accepted = [value for value, _ in composites if value is not None]
            quality = sum(fraction for _, fraction in composites) / len(composites)
            value = sum(accepted) / len(accepted) if accepted else None
            result.rows.append(Row(site['id'], year, month, variable, value, self.config['unit'],
                                   self.config['source_label'], round(quality, 4),
                                   'ok' if accepted else 'low_quality'))
        return result
