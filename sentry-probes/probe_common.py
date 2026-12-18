import os
from pathlib import Path
def dsn():
    for line in (Path.home() / ".config/perry-sentry/sentry.env").read_text().splitlines():
        if line.startswith("SENTRY_DSN="):
            return line.split("=", 1)[1].strip()
