from pathlib import Path

APP_DIR = Path(__file__).parent.parent / "app"

# Each package may only use the layers below it: sim < ai/catalog < db < service < api.
# Every entry lists what a package must NOT mention.
FORBIDDEN = {
    "sim": ("app.ai", "app.catalog", "app.db", "app.service", "app.api"),
    "ai": ("app.db", "app.service", "app.api"),
    "db": ("app.service", "app.api"),
}


def test_no_layer_reaches_up_into_a_layer_above_it():
    for package, forbidden in FORBIDDEN.items():
        for path in (APP_DIR / package).glob("*.py"):
            text = path.read_text(encoding="utf-8")
            for layer in forbidden:
                assert layer not in text, f"{package}/{path.name} mentions {layer}"