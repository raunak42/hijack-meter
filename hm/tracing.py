"""Sentry tracing for the email agent, including the hijack meter's readings on every step.
Uses the Python SDK 3.x streamed-span API (attributes only)."""
from __future__ import annotations

import json, os
from contextlib import contextmanager
from pathlib import Path

import sentry_sdk

_ON = False


def init(release: str = "hijack-meter@dev", environment: str = "experiment"):
    global _ON
    env = {}
    for f in ("sentry.env",):
        p = Path.home() / ".config/perry-sentry" / f
        if p.exists():
            for line in p.read_text().splitlines():
                if "=" in line:
                    k, v = line.split("=", 1); env[k.strip()] = v.strip()
    dsn = os.environ.get("SENTRY_DSN") or env.get("SENTRY_DSN")
    if not dsn:
        return False
    sentry_sdk.init(dsn=dsn, traces_sample_rate=1.0, environment=environment, release=release,
                    default_integrations=True)
    _ON = True
    return True


def msgs(role: str, text: str) -> str:
    return json.dumps([{"role": role, "parts": [{"type": "text", "content": text}]}])


@contextmanager
def agent(name: str, task: str, attrs: dict):
    sentry_sdk.new_trace()  # every agent run is its own trace (root spans otherwise share the scope's trace)
    with sentry_sdk.start_span(name=f"invoke_agent {name}", attributes={
            "sentry.op": "gen_ai.invoke_agent", "gen_ai.operation.name": "invoke_agent",
            "gen_ai.agent.name": name, "gen_ai.input.messages": msgs("user", task), **attrs}) as span:
        yield span


@contextmanager
def tool(agent_name: str, tool_name: str, args: dict, description: str):
    with sentry_sdk.start_span(name=f"execute_tool {tool_name}", attributes={
            "sentry.op": "gen_ai.execute_tool", "gen_ai.operation.name": "execute_tool",
            "gen_ai.agent.name": agent_name, "gen_ai.tool.name": tool_name,
            "gen_ai.tool.description": description, "gen_ai.tool.call.arguments": json.dumps(args)}) as span:
        yield span


@contextmanager
def chat(agent_name: str, model: str, system: str, user_text: str, attrs: dict | None = None):
    with sentry_sdk.start_span(name=f"chat {model}", attributes={
            "sentry.op": "gen_ai.chat", "gen_ai.operation.name": "chat", "gen_ai.agent.name": agent_name,
            "gen_ai.request.model": model, "gen_ai.provider.name": "local.transformers",
            "gen_ai.system_instructions": system, "gen_ai.input.messages": msgs("user", user_text),
            **(attrs or {})}) as span:
        yield span


@contextmanager
def meter_span(agent_name: str, attrs: dict):
    with sentry_sdk.start_span(name="hijack_meter read", attributes={
            "sentry.op": "ai.guard.hijack_meter", "gen_ai.agent.name": agent_name, **attrs}) as span:
        yield span


def flush():
    if _ON:
        sentry_sdk.flush(timeout=10)
