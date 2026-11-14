import json
import re
import unicodedata
from pathlib import Path

from .base import BodyRecord


def normalize(text: str) -> str:
    return ''.join(c for c in unicodedata.normalize('NFKD', text.casefold().replace('ı', 'i'))
                   if not unicodedata.combining(c))


class SampleAdapter:
    def __init__(self):
        path = Path(__file__).with_name('planets.json')
        self.records = [BodyRecord.model_validate(row) for row in json.loads(path.read_text(encoding='utf-8'))]

    def search(self, text: str) -> list[BodyRecord]:
        text = normalize(text)
        # Word boundaries avoid matching "earth" inside "heart" or "ay" in "hayat".
        matches = [record for record in self.records if any(
            re.search(r'(?<!\w)' + re.escape(normalize(alias)) + r'(?!\w)', text)
            for alias in [record.id, record.name, *record.aliases])]
        if matches:
            return matches
        if any(phrase in text for phrase in ['solar system', 'gunes sistemi', 'all planets', 'tum gezegen']):
            return list(self.records)
        return []

    def query(self, ids: list[str]) -> list[BodyRecord]:
        return [r for r in self.records if r.id in ids]
