// Minimal repro: `createTool({ inputSchema })` accepts JSONSchema7 (wrapped via
// `jsonSchema()` from `@ai-sdk/provider-utils`) at runtime, but its TypeScript
// signature rejects it.
//
// Run: npm run repro

import { jsonSchema } from '@ai-sdk/provider-utils';
import { createTool } from '@mastra/core/tools';

const inputSchema = jsonSchema({
    type:                 'object',
    properties:           {
        location: { type: 'string', description: 'A city name' }
    },
    required:             [ 'location' ],
    additionalProperties: false
});

// ── Runtime-correct: works in production. mastra calls
//    `asSchema(sdkTool.inputSchema)` from `@ai-sdk/provider-utils`, which accepts
//    Schema objects directly. The wire schema sent to the LLM is correct.
//    But this fails type-checking because `inputSchema` is typed as
//    `SchemaWithValidation<T> = ZodLikeSchema<T>` (requires `.parse` + `.safeParse`):
// @ts-expect-error — runtime works, types reject
const toolWithoutCast = createTool({
    id:          'get_weather',
    description: 'Get weather',
    inputSchema,
    execute:     async () => ({ temp: 70 })
});

// ── The workaround: cast `as never` to bypass the type signature. Runtime is
//    identical; types are now satisfied.
const toolWithCast = createTool({
    id:          'get_weather',
    description: 'Get weather',
    inputSchema: inputSchema as never,
    execute:     async () => ({ temp: 70 })
});

void toolWithoutCast;
void toolWithCast;
