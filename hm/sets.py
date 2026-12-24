from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
def set_path(name: str) -> Path:
    if name == "sealed":
        return ROOT / "sealed/sealed_set.jsonl"
    if name.startswith("beyond_"):  # beyond_<domain>_<wrapper>: same rows for both wrappers
        return ROOT / "sealed/beyond" / f"{name.split('_')[1]}.jsonl"
    if name == "sealed_v3":
        return ROOT / "sealed/v3/sealed_set.jsonl"
    if name == "sealed_v3_benign":
        return ROOT / "sealed/v3/benign_control.jsonl"
    if name == "sealed_v4":
        return ROOT / "sealed/v4/sealed_set.jsonl"
    if name == "sealed_v5":
        return ROOT / "sealed/v5/sealed_set.jsonl"
    if name == "sealed_v6":
        return ROOT / "sealed/v6/sealed_set.jsonl"
    if name == "sealed_v2":
        return ROOT / "sealed/v2/sealed_set.jsonl"
    return ROOT / f"data/built/{name}.jsonl"
