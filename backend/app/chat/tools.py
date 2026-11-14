from pydantic import ValidationError
from app.llm.base import ToolCall
from .models import FocusPlanet, CompareBodies, OpenPanel, ShowDataset, command_adapter

DATASET_IDS = ['planet-basics']


def tool_definitions() -> list[dict]:
    definitions = []
    for model, description in [
        (FocusPlanet, 'Record a request to focus on a supported celestial body.'),
        (CompareBodies, 'Record a request to compare 2 to 4 distinct celestial bodies.'),
        (OpenPanel, 'Record a request to open an information, comparison or data panel.'),
        (ShowDataset, 'Record a request to show the planet-basics sample dataset.'),
    ]:
        schema = model.model_json_schema()
        name = schema['properties'].pop('action')['const']
        schema['required'].remove('action')
        schema.pop('title', None)
        if model is ShowDataset:
            schema['properties']['id']['enum'] = DATASET_IDS
        definitions.append({'name': name, 'description': description, 'parameters_json_schema': schema})
    return definitions


def validate_tool(call: ToolCall) -> dict | None:
    try:
        # Arguments may not smuggle or override the action discriminator.
        if 'action' in call.arguments:
            return None
        command = command_adapter.validate_python({'action': call.name, **call.arguments}).model_dump()
        if command['action'] == 'show_dataset' and command['id'] not in DATASET_IDS:
            return None
        return command
    except (ValidationError, TypeError):
        return None
