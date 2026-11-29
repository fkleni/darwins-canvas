from pathlib import Path

SIM_DIR = Path(__file__).parent.parent / "app" / "sim"
HIGHER_LAYERS = ("app.ai", "app.catalog", "app.db")


def test_the_simulation_never_imports_the_layers_above_it():
    for path in SIM_DIR.glob("*.py"):
        text = path.read_text(encoding="utf-8")
        for layer in HIGHER_LAYERS:
            assert layer not in text, f"{path.name} mentions {layer}"

AI_DIR = Path(__file__).parent.parent / "app" / "ai"

def test_the_ai_layer_never_imports_the_database():
    for path in AI_DIR.glob("*.py"):
        assert "app.db" not in path.read_text(encoding="utf-8"), path.name