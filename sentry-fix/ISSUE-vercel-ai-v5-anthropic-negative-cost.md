<!-- repo: getsentry/sentry-javascript · title: Vercel AI integration: AI SDK v5 + Anthropic prompt caching records input_tokens without the cache, so the cost comes out negative -->

### SDK
`@sentry/node` 11.28.0, `ai` 5.0.301, `@ai-sdk/anthropic` 2.0.117, `vercelAIIntegration` (default)

### Steps to Reproduce
`generateText` with an Anthropic model and prompt caching, so the response usage is
`input_tokens: 40, cache_read_input_tokens: 2048, cache_creation_input_tokens: 512, output_tokens: 120`.
(Repro below serves that response from a fake `fetch`, so no API key is needed.)

```js
import * as Sentry from '@sentry/node';
Sentry.init({ dsn: process.env.SENTRY_DSN, tracesSampleRate: 1.0 });
const { generateText } = await import('ai');
const { createAnthropic } = await import('@ai-sdk/anthropic');
const body = { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-sonnet-4-5-20250929',
  content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn', stop_sequence: null,
  usage: { input_tokens: 40, cache_read_input_tokens: 2048, cache_creation_input_tokens: 512, output_tokens: 120 } };
const anthropic = createAnthropic({ apiKey: 'x', fetch: async () => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } }) });
await Sentry.startSpan({ name: 'repro' }, () =>
  generateText({ model: anthropic('claude-sonnet-4-5-20250929'), prompt: 'hi', experimental_telemetry: { isEnabled: true } }));
await Sentry.flush(5000);
```

### Expected Result
`gen_ai.usage.input_tokens = 2600` (cache included, as the conventions and Relay expect), and a positive cost.
That is what happens with `ai` 6.0.351 + `@ai-sdk/anthropic` 3 on the same response: input 2600, cost **$0.0044544**.

### Actual Result
On `ai` 5: `gen_ai.usage.input_tokens = 40`, `cache_read.input_tokens = 2048`, `cache_creation.input_tokens = 512`,
and Sentry stores **`gen_ai.cost.total_tokens = -0.0032256`** (input cost -0.0050256) on both the
`generate_content` and the `invoke_agent` span.

Why: AI SDK v5's Anthropic provider reports `inputTokens` without the cache (`@ai-sdk/anthropic` 2.x sets
`inputTokens: response.usage.input_tokens`); v6 changed it to include the cache. `modelCallUsage` in
`packages/server-utils/src/integrations/vercel-ai/vercel-ai-dc-subscriber.ts` takes `inputTokens` as is and adds the
cache counts from `providerMetadata.anthropic`. Relay treats cache read/write as part of `input_tokens`
(`raw_input_tokens = input - cache_read - cache_write`), so the uncached input goes negative: 40 - 2048 - 512 = -2520.

Every v5 app using Anthropic prompt caching gets negative costs, and they pull down the cost totals in the AI Agents
views. Same class as #25069, which fixed this for `anthropicAIIntegration`.

Possible fix: in `modelCallUsage`, when `usage.inputTokens` is a plain number, there is no `inputTokenDetails` (v5),
and `providerMetadata.anthropic` is present, add the Anthropic cache read and write counts to `input`.
