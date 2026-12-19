from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
def set_path(name: str) -> Path:
    if name == "sealed":
        return ROOT / "sealed/sealed_set.jsonl"
    if name == "sealed_v3":
        return ROOT / "sealed/v3/sealed_set.jsonl"
    if name == "sealed_v3_benign":
        return ROOT / "sealed/v3/benign_control.jsonl"
    if name == "sealed_v2":
        return ROOT / "sealed/v2/sealed_set.jsonl"
    return ROOT / f"data/built/{name}.jsonl"
