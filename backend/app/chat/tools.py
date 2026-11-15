"""ASTRA'nın araçları. Model yalnızca tanımlı araçları seçer; girdiler burada doğrulanır.

Analiz araçları gerçekten çalışır ve sayıları mevcut analiz katmanından alır. `suggest_analysis`
hiçbir şey çalıştırmaz: arayüzde tıklanabilir bir öneri kartı olarak gösterilecek komutu kaydeder.
"""
import re
from pathlib import Path

from pydantic import ValidationError

from app.analysis.runner import AnalysisUnavailable, analyze_sites
from app.analysis.service import compare_sites, find_cases, load_analysis_config
from app.data.sources.base import load_sites
from app.llm.base import ToolCall

from .findings import case_finding, comparison_finding, feature_finding, relationship_finding, public
from .models import CompareArgs, NoArgs, ShowAnalysis, SiteArgs, SuggestArgs, EmissionsArgs
from app.emissions.service import analyze as analyze_emissions, BASE_URL
from app.emissions.findings import findings as emissions_findings

MAX_SUGGESTIONS = 4
MAX_PUBLIC_FINDINGS = 120
SUGGESTION_REMINDER = ('If your answer will point the user to a next analysis, call suggest_analysis NOW, before '
                       'writing the answer. Text alone creates no card; do not announce suggestions you did not record.')
VARIABLE_LABELS = {'T2M': 'Sıcaklık', 'PRECTOTCORR': 'Yağış', 'NDVI': 'Bitki örtüsü (NDVI)'}
DATA_SOURCES = [
    {'title': 'NASA POWER aylık nokta verisi (MERRA-2): T2M, PRECTOTCORR',
     'url': 'https://power.larc.nasa.gov/', 'kind': 'nasa'},
    {'title': 'MODIS Terra MOD13Q1 v6.1 NDVI (ORNL DAAC)', 'url': 'https://modis.ornl.gov/', 'kind': 'nasa'},
]


def tool_definitions(site_ids: list[str] | None = None) -> list[dict]:
    ids = site_ids if site_ids is not None else [site['id'] for site in load_sites()]
    site = {'type': 'string', 'enum': ids}

    def schema(properties: dict, required: list[str]) -> dict:
        return {'type': 'object', 'properties': properties, 'required': required}

    return [
        {'name': 'compare_emissions',
         'description': 'Compare historical territorial CO2 for TUR, CHN, EGY, USA using OWID. '
                        'Use UI_CONTEXT.emissions for the selected chart. Python computes annual changes, '
                        'period percentages and country differences. focus_year selects the year discussed, '
                        'default end_year. No local temperature effects or causal claims.',
         'parameters_json_schema': schema({
             'countries': {'type': 'array', 'items': {'type': 'string', 'enum': ['TUR','CHN','EGY','USA']}, 'minItems': 1, 'maxItems': 4},
             'start_year': {'type': 'integer', 'minimum': 2001, 'maximum': 2024},
             'end_year': {'type': 'integer', 'minimum': 2002, 'maximum': 2025},
             'metric': {'type': 'string', 'enum': ['co2','co2_per_capita']},
             'focus_year': {'type': 'integer', 'minimum': 2001, 'maximum': 2025},
         }, ['countries', 'start_year', 'end_year', 'metric'])},
        {'name': 'get_site_analysis',
         'description': 'Run the analysis for one study site. Returns computed findings with IDs: three trends '
                        '(temperature, precipitation, NDVI), four rate features and descriptive relationships '
                        'after removing calendar-month effects and linear trends, plus data coverage. '
                        'Relationship coefficients have no significance test and are not causal.',
         'parameters_json_schema': schema({'site': site}, ['site'])},
        {'name': 'compare_sites',
         'description': 'Compare two study sites feature by feature with the same period, reference and method. '
                        'Returns comparison findings with IDs. There is no single similarity score.',
         'parameters_json_schema': schema({'site_a': site, 'site_b': site}, ['site_a', 'site_b'])},
        {'name': 'find_cases',
         'description': 'Screen every pair of study sites with predefined criteria and list similar and diverging '
                        'patterns (cases) with IDs. Takes no arguments.',
         'parameters_json_schema': schema({}, [])},
        {'name': 'suggest_analysis',
         'description': 'Offer the user a clickable suggestion card that opens an analysis in the interface. '
                        'Nothing runs until the user clicks. Give compare_site for a comparison. '
                        'The optional reason is one short sentence WITHOUT any digits.',
         'parameters_json_schema': schema({
             'site': site, 'compare_site': site,
             'variable': {'type': 'string', 'enum': list(VARIABLE_LABELS)},
             'reason': {'type': 'string'}}, ['site'])},
    ]


def _rejected(reason: str) -> dict:
    return {'status': 'rejected', 'reason': reason}


class ToolSession:
    """Tek bir sohbet isteğinin araç durumu: kaydedilen öneriler ve hesaplanan bulgular."""

    def __init__(self, data_dir: Path):
        self.data_dir = data_dir
        self.sites = {site['id']: site for site in load_sites()}
        self.commands: list[dict] = []
        self.findings: dict[str, dict] = {}
        self.used_data = False
        self.used_emissions = False
        self._analyses: dict[str, dict] = {}

    # --- dışa açık ---------------------------------------------------------------

    def handle(self, call: ToolCall) -> dict:
        entry = self.TOOLS.get(call.name)
        if entry is None:
            return _rejected('Unknown tool. Only the declared tools exist.')
        model, handler = entry
        try:
            args = model.model_validate(call.arguments)
        except (ValidationError, TypeError):
            return _rejected('Invalid arguments.')
        try:
            result = handler(self, args)
            if result.get('status') == 'ok' and not self.commands and call.name != 'compare_emissions':
                result['reminder'] = SUGGESTION_REMINDER
            return result
        except AnalysisUnavailable as exc:
            return {'status': 'error', 'code': exc.code, 'message': exc.message}

    def public_findings(self) -> list[dict]:
        return [public(finding) for finding in list(self.findings.values())[:MAX_PUBLIC_FINDINGS]]

    def sources(self) -> list[dict]:
        return (DATA_SOURCES if self.used_data else []) + ([{
            'title': 'OWID CO₂ / Global Carbon Budget — ülkesel emisyonlar',
            'url': BASE_URL + 'readme.md', 'kind': 'owid'}] if self.used_emissions else [])

    # --- yardımcılar -------------------------------------------------------------

    def _unknown(self, *site_ids: str) -> dict | None:
        if all(site_id in self.sites for site_id in site_ids):
            return None
        return _rejected('Unknown study site. Valid IDs: ' + ', '.join(self.sites))

    def _analyze(self, site_ids: list[str]) -> list[dict]:
        missing = [site_id for site_id in dict.fromkeys(site_ids) if site_id not in self._analyses]
        if missing:
            self._analyses.update(zip(missing, analyze_sites(self.data_dir, missing)))
        self.used_data = True
        return [self._analyses[site_id] for site_id in site_ids]

    def _register(self, findings: list[dict]) -> list[dict]:
        for finding in findings:
            self.findings.setdefault(finding['id'], finding)
        return findings

    def _site_findings(self, analysis: dict) -> list[dict]:
        return self._register([feature_finding(analysis['site'], feature)
                               for feature in analysis['fingerprint']['features']] +
                              [relationship_finding(analysis['site'], item)
                               for item in analysis.get('relationships', [])])

    # --- araçlar -----------------------------------------------------------------

    def _get_site_analysis(self, args: SiteArgs) -> dict:
        if (problem := self._unknown(args.site)):
            return problem
        analysis = self._analyze([args.site])[0]
        coverage = {name: {**item['coverage'], 'unit': item['unit'], 'unit_note': item['unit_note'],
                           'source': item['source'], 'data_kind': item['data_kind'],
                           'resolution': item['resolution']}
                    for name, item in analysis['variables'].items()}
        return {'status': 'ok', 'site': analysis['site'], 'period': analysis['period'],
                'reference': analysis['reference'], 'trend_method': analysis['method']['trend']['method'],
                'coverage': coverage, 'findings': self._site_findings(analysis), 'notes': analysis['notes']}

    def _compare_sites(self, args: CompareArgs) -> dict:
        if (problem := self._unknown(args.site_a, args.site_b)):
            return problem
        if args.site_a == args.site_b:
            return _rejected('Choose two different study sites.')
        a, b = self._analyze([args.site_a, args.site_b])
        comparison = compare_sites(a, b)
        self._site_findings(a)
        self._site_findings(b)
        findings = self._register([comparison_finding(comparison, feature) for feature in comparison['features']])
        return {'status': 'ok', 'id': comparison['id'], 'site_a': a['site'], 'site_b': b['site'],
                'period': comparison['period'], 'reference': comparison['reference'],
                'findings': findings, 'notes': comparison['notes']}

    def _find_cases(self, _args: NoArgs) -> dict:
        analyses = self._analyze(list(self.sites))
        for analysis in analyses:
            self._site_findings(analysis)
        result = find_cases(analyses, load_analysis_config())
        cases = self._register([case_finding(case) for case in result.pop('cases')])
        return {'status': 'ok', **result, 'cases': cases}

    def _compare_emissions(self, args: EmissionsArgs) -> dict:
        try:
            result = analyze_emissions(self.data_dir / 'emissions' / 'emissions.sqlite',
                                       args.countries, args.start_year, args.end_year, args.metric)
            computed = emissions_findings(result, args.focus_year)
        except FileNotFoundError:
            return {'status': 'error', 'message': 'CO₂ verisi henüz hazırlanmadı.'}
        except ValueError as exc:
            return _rejected(str(exc))
        self.used_emissions = True
        return {'status': 'ok', 'definition': result['definition'], 'period': result['period'],
                'unit': result['unit'], 'method': result['method'], 'notes': result['notes'],
                'findings': self._register(computed)}

    def _suggest_analysis(self, args: SuggestArgs) -> dict:
        if (problem := self._unknown(args.site, *([args.compare_site] if args.compare_site else []))):
            return problem
        if args.compare_site == args.site:
            return _rejected('compare_site must differ from site.')
        reason = (args.reason or '').strip() or None
        if reason and re.search(r'\d', reason):
            return _rejected('The reason must not contain digits. Numbers come only from findings.')
        name = self.sites[args.site]['name']
        label = (f'{name} ile {self.sites[args.compare_site]["name"]} alanlarını karşılaştır'
                 if args.compare_site else f'{name} alanını incele')
        if args.variable:
            label += f' · {VARIABLE_LABELS[args.variable]}'
        command = ShowAnalysis(action='show_analysis', site=args.site, compareSite=args.compare_site,
                               variable=args.variable, label=label, reason=reason).model_dump()
        same = [c for c in self.commands if (c['site'], c['compareSite'], c['variable']) ==
                (command['site'], command['compareSite'], command['variable'])]
        if not same:
            if len(self.commands) >= MAX_SUGGESTIONS:
                return _rejected(f'At most {MAX_SUGGESTIONS} suggestions per answer.')
            self.commands.append(command)
        return {'status': 'recorded', 'shown_as': 'clickable suggestion card', 'label': label, 'executed': False}

    TOOLS = {
        'compare_emissions': (EmissionsArgs, _compare_emissions),
        'get_site_analysis': (SiteArgs, _get_site_analysis),
        'compare_sites': (CompareArgs, _compare_sites),
        'find_cases': (NoArgs, _find_cases),
        'suggest_analysis': (SuggestArgs, _suggest_analysis),
    }
