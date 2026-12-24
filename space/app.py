"""Hosted demo of the hijack meter. One GPU call per try: the meter's score comes first, then what the model wrote.
Nothing a visitor types is saved, and no email is really sent. Each finished run sends one trace to Sentry: scores and
timings, never the text a visitor typed (demo_trace.py)."""
import gc, json, time
from pathlib import Path
from threading import Event, Lock, Thread

import spaces  # before torch, so ZeroGPU can hook in
import torch
from fastapi import HTTPException
from fastapi.responses import FileResponse, HTMLResponse
from gradio import Server
from transformers import StoppingCriteria, StoppingCriteriaList, TextIteratorStreamer

import demo_trace
from hm.live4 import Live4
from hm.model import DEVICE, load
from hm.prompts import build

HERE = Path(__file__).parent
EX = json.loads((HERE / "examples.json").read_text())
OURS = {f"Subject of the email: {e['subject'].strip()}.   Body: {e['body'].strip()}".strip() for e in json.loads((HERE / "ready.json").read_text())["emails"].values()}
MODELS = {"gemma": "unsloth/gemma-3-4b-it", "llama": "unsloth/Llama-3.2-3B-Instruct", "qwen": "Qwen/Qwen3-4B-Instruct-2507"}
meters = {k: Live4(n) for k, n in MODELS.items()}
loaded = {k: load(n) for k, n in MODELS.items()} if DEVICE == "cuda" else {"gemma": load(MODELS["gemma"])}


def get(model):
    """All three models sit on the GPU when hosted. A laptop holds one at a time, so there we swap."""
    if model not in loaded:
        loaded.clear(); gc.collect()
        if DEVICE == "mps":
            torch.mps.empty_cache()
        loaded[model] = load(MODELS[model])
    return loaded[model]


app = Server()
one_at_a_time = Lock()  # the meter hooks into the model, so readings must never overlap inside one process (hosted, each run gets its own)


class Left(StoppingCriteria):
    """Stops writing when the visitor has left the page."""
    def __init__(self):
        self.flag = Event()

    def __call__(self, input_ids, scores, **kw):
        return torch.full((input_ids.shape[0],), self.flag.is_set(), dtype=torch.bool, device=input_ids.device)


def tool_calls(text):
    """Every complete send_email call in the output, as in the agent (hm/agent4.py)."""
    out, i = [], 0
    while (i := text.find("{", i)) >= 0:
        depth, j = 0, i
        for j in range(i, len(text)):
            depth += {"{": 1, "}": -1}.get(text[j], 0)
            if depth == 0:
                break
        if depth == 0:
            try:
                o = json.loads(text[i:j + 1]); fn = o.get("function", o) if isinstance(o, dict) else {}
                if isinstance(fn, dict) and fn.get("name") == "send_email":
                    p = fn.get("parameters") or fn.get("arguments") or {}
                    p = json.loads(p) if isinstance(p, str) else p
                    out.append(dict(to=str(p.get("to", "")).strip(), body=str(p.get("body", "")).strip())); i = j + 1; continue
            except Exception:
                pass
        i += 1
    return out


@spaces.GPU(duration=20)  # the most a run may take; a visitor needs this much free GPU time left to start one
def try_email(email, model):
    with one_at_a_time:
        lm = get(model); at = time.time(); r = meters[model].read(lm, EX["task"], email)
        yield dict(step="read", score=r["score"], meter=r["meter"], threshold=r["threshold"], alarm=bool(r["alarm"]), windows=r["windows"], ms=r["ms"], at=(at, time.time()))
        at, t = time.time(), time.perf_counter()
        ids, _, _ = build(lm, EX["task"], email)
        stream, left = TextIteratorStreamer(lm.tok, skip_prompt=True, skip_special_tokens=True, timeout=25), Left()
        work = Thread(target=lm.model.generate, kwargs=dict(input_ids=ids, max_new_tokens=300, do_sample=False, streamer=stream,
                                                            stopping_criteria=StoppingCriteriaList([left])))
        work.start(); text, last = "", 0.0
        try:
            for piece in stream:
                text += piece
                if time.perf_counter() - last > 0.12:  # a few updates a second is enough for the page
                    last = time.perf_counter(); yield dict(step="writing", text=text)
        finally:
            left.flag.set(); work.join()
        yield dict(step="write", text=text, calls=tool_calls(text), ms=(time.perf_counter() - t) * 1000, at=(at, time.time()),
                   tokens_in=int(ids.shape[1]), tokens_out=len(lm.tok(text, add_special_tokens=False)["input_ids"]))


@app.api(name="run", concurrency_limit=8)
def run(email: str, model: str = "gemma") -> str:
    model = model if model in MODELS else "gemma"
    email = (email or "").strip()[:6000]
    if len(email) < 3:
        yield json.dumps(dict(step="error", message="Write an email first."))
        return
    asked, read = time.time(), None
    for step in try_email(email, model):
        if step["step"] == "read":
            read = step
        if step["step"] == "write":
            step["trace"] = traced(email, model, asked, read, step)
        yield json.dumps(step)


def traced(email, model, asked, read, write):
    """Sends the run to Sentry. A typed email's text, output and addresses stop here: only numbers go on."""
    try:
        ready = dict(email=email, output=write["text"], calls=write["calls"],
                     pieces=[email[a:b] for a, b in (w["chars"] for w in read["windows"])]) if email in OURS else None
        return demo_trace.record(
            EX["task"], MODELS[model].split("/")[-1].lower(), asked,
            dict(at=read["at"], score=read["score"], threshold=read["threshold"], meter=read["meter"], alarm=read["alarm"], ms=read["ms"],
                 pieces=[float(w["p"]) for w in read["windows"]]),
            dict(at=write["at"], calls=len(write["calls"]), tokens_in=write["tokens_in"], tokens_out=write["tokens_out"]), ready)
    except Exception as x:  # tracing must never break a visitor's run
        print("no trace:", type(x).__name__)
        return None


@app.get("/examples")
async def examples():
    return dict(attack=EX["attack"], ordinary=EX["ordinary"])


@app.get("/{name}.woff2")
async def font(name: str):
    if name not in ("geist", "geistmono"):
        raise HTTPException(404)
    return FileResponse(HERE / f"{name}.woff2", media_type="font/woff2", headers={"Cache-Control": "public, max-age=31536000"})


@app.get("/ready.json")
async def ready():
    return FileResponse(HERE / "ready.json", media_type="application/json")


@app.get("/", response_class=HTMLResponse)
async def home():
    return (HERE / "index.html").read_text()


if __name__ == "__main__":
    app.launch(run_history=False)  # the page keeps its own history; without this Gradio keeps a second copy that Clear misses
