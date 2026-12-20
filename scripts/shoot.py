"""Screenshot a page section in headless Chrome. Always cleans up: own process group, throwaway profile, killed in finally.

usage: uv run --no-project --with websocket-client python scripts/shoot.py URL OUT.png WIDTH [HEIGHT] [SCROLL_TO_ID]
"""
import json, os, shutil, signal, subprocess, sys, tempfile, time, urllib.request

import websocket

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
url, out, width = sys.argv[1], sys.argv[2], int(sys.argv[3])
height = int(sys.argv[4]) if len(sys.argv) > 4 else 900
anchor = sys.argv[5] if len(sys.argv) > 5 else None

profile = tempfile.mkdtemp(prefix="hm-shoot-")
port = 9400 + os.getpid() % 500
proc = subprocess.Popen([CHROME, "--headless=new", f"--remote-debugging-port={port}", f"--user-data-dir={profile}",
                         "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "about:blank"],
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
signal.signal(signal.SIGALRM, lambda *_: (_ for _ in ()).throw(TimeoutError("watchdog")))
signal.alarm(60)
try:
    for _ in range(100):
        try:
            tabs = json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=1)); break
        except Exception:
            time.sleep(0.1)
    ws = websocket.create_connection(next(t for t in tabs if t["type"] == "page")["webSocketDebuggerUrl"], timeout=30)
    n = 0
    def cdp(method, **params):
        global n; n += 1; ws.send(json.dumps({"id": n, "method": method, "params": params}))
        while True:
            m = json.loads(ws.recv())
            if m.get("id") == n: return m.get("result", {})
    cdp("Emulation.setDeviceMetricsOverride", width=width, height=height, deviceScaleFactor=2, mobile=width < 600)
    cdp("Emulation.setEmulatedMedia", features=[{"name": "prefers-reduced-motion", "value": "reduce"}])
    cdp("Page.enable"); cdp("Page.navigate", url=url); time.sleep(2.5)
    if anchor:
        cdp("Runtime.evaluate", expression=f"(()=>{{const e=document.getElementById('{anchor}');window.scrollTo({{top:e.getBoundingClientRect().top+window.scrollY-70,behavior:'instant'}});return window.scrollY}})()", returnByValue=True)
        time.sleep(1.5)
    over = cdp("Runtime.evaluate", expression="document.documentElement.scrollWidth > window.innerWidth", returnByValue=True)
    print("horizontal overflow:", over["result"]["value"])
    import base64
    open(out, "wb").write(base64.b64decode(cdp("Page.captureScreenshot", format="png")["data"]))
    print("saved", out)
finally:
    signal.alarm(0)
    try: os.killpg(proc.pid, signal.SIGKILL)
    except ProcessLookupError: pass
    proc.wait(timeout=10)
    shutil.rmtree(profile, ignore_errors=True)
