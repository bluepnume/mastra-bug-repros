# Mastra bug repro: OpenAI strict-mode incompatibility

Demonstrates that `@mastra/schema-compat`'s `zodToJsonSchema` produces schemas
that don't work with OpenAI's strict-mode structured outputs:

- **zod v3 schemas with `.optional()`** → HTTP 400 from OpenAI (`Missing 'optional'` in required)
- **zod v4 schemas with `.optional()`** → HTTP 200 but type is mangled to `["string","number","boolean","null"]`

## Run

```sh
npm install
OPENAI_API_KEY=sk-... npm run repro
```

The script forwards the actual request to OpenAI's `/v1/responses` endpoint and
prints the wire schema + status for both v3 and v4 paths so you can see the bug
end-to-end.

## Root cause

`@mastra/schema-compat/dist/zod-to-json.js`:

```js
export function zodToJsonSchema(zodSchema, ...) {
    if (zodSchema?._zod) {
        // v4 path
        const jsonSchema = zV4.toJSONSchema(zodSchema, { unrepresentable: 'any', ... });
        return fixAnyOfNullable(jsonSchema);  // ← only runs for v4
    } else {
        // v3 path - no strict-mode adjustment
        return zodToJsonSchemaOriginal(zodSchema, ...);
    }
}
```

`fixAnyOfNullable` (also in `@mastra/schema-compat/dist/index.js`) fills empty
`{}` property schemas with `["string","number","boolean","null"]` via
`defaultEmptySchemaHandler`. That's where the v4 mangling comes from. The v3
path skips this entirely.

`OpenAISchemaCompatLayer.processZodType` has correct `.optional()` →
`.nullable().transform(null→undefined)` logic that handles BOTH v3 and v4 — but
it's gated behind `!supportsStructuredOutputs` so it never runs for modern OpenAI
models.
