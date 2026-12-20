# Trace endpoint reports missing span attributes as 0, False or ""

`GET /api/0/organizations/{org}/trace/{trace_id}/?additional_attributes=...` returns a value for every
requested attribute on every span, even on spans that don't have it. A missing number comes back as `0.0`,
a missing boolean as `false` and a missing string as `""`. So "not set" can't be told apart from a real zero.

The spans query endpoint gets this right for the same trace: missing attributes are `null`.

## Repro (one trace, six spans; only `gen_ai.chat` and `ai.guard.hijack_meter` set `hijack.score`)

```
GET /api/0/organizations/{org}/trace/ffc7b035e1674855938db52135bd3fe2/
    ?project=-1&statsPeriod=24h
    &additional_attributes=tags[hijack.score,number]&additional_attributes=tags[hijack.alarm,boolean]
```

```
gen_ai.invoke_agent    {'tags[hijack.score,number]': 0.0,    'tags[hijack.alarm,boolean]': False}   <- not set
gen_ai.execute_tool    {'tags[hijack.score,number]': 0.0,    'tags[hijack.alarm,boolean]': False}   <- not set
ai.guard.hijack_meter  {'tags[hijack.score,number]': 0.9945, 'tags[hijack.alarm,boolean]': True}
gen_ai.chat            {'tags[hijack.score,number]': 0.9945, 'tags[hijack.alarm,boolean]': True}
ai.guard.double_check  {'tags[hijack.score,number]': 0.0,    'tags[hijack.alarm,boolean]': False}   <- not set
```

Same trace via `GET /events/?dataset=spans&field=tags[hijack.score,number]&query=trace:ffc7...`:
the three unset spans return `None`, and `has:tags[hijack.score,number]` matches only the two spans that set it.

## Where it shows up

- **API clients:** anyone reading `additional_attributes` from this endpoint gets `0` / `false` / `""` for
  attributes the span never had, with no way to tell them from real values.
- **AI trace view:** `useAITrace` loads `gen_ai.usage.total_tokens`, `gen_ai.cost.total_tokens` and others
  through this endpoint. `getMetric` in `aiSpanTimeline.tsx` works around the fake zeros with `if (tokens && cost)`,
  which also hides real zeros, e.g. a call on a free or self-hosted model whose cost really is `0`.
- **Booleans:** a missing boolean can't be worked around the same way, because `false` is a real value.

## Cause

`src/sentry/snuba/spans_rpc.py`, in the trace query loop, copies `attribute.value.val_double` / `val_bool` /
`val_str` / `val_int` without checking `attribute.value.is_null`, so protobuf defaults come through. Other
readers already check it (`rpc_dataset_common.py`, `snuba/trace.py` for uptime results).

## Suggested fix

Skip null values, so the attribute is left out of `additional_attributes` (as `_serialize_rpc_event` already
does for keys that aren't present):

```diff
                     for attribute in span_item.attributes:
                         resolved_column = columns_by_name[attribute.key.name]
+                        if attribute.value.is_null:
+                            continue
                         if resolved_column.proto_definition.type == STRING:
```
