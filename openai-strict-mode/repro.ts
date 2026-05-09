// Minimal repro: mastra's schema-compat is broken for OpenAI strict-mode structured
// outputs / tool calling. Two failure modes depending on which zod version you hand it.
//
// Run: OPENAI_API_KEY=sk-... npm run repro

import { z as z4 } from 'zod';
import { z as z3 } from 'zod/v3';

import { createOpenAI } from '@ai-sdk/openai';
import { Agent as MastraAgent } from '@mastra/core/agent';

const apiKey = process.env.OPENAI_API_KEY;

if (!apiKey) {
    throw new Error('Set OPENAI_API_KEY in env');
}

// Capture the wire request body sent to /v1/responses, forward to real OpenAI.
type Capture = { requestBody : unknown, status : number, responseBody : unknown };

const makeCapturingFetch = () : { captured : Array<Capture>, fetcher : typeof fetch } => {
    const captured : Array<Capture> = [];

    const fetcher : typeof fetch = async (input, init) => {
        const requestBody = init?.body && typeof init.body === 'string'
            ? JSON.parse(init.body) as unknown
            : undefined;

        const response = await fetch(input, init);
        const cloned = response.clone();
        const responseBody = await cloned.json().catch(() => cloned.text());

        captured.push({ requestBody, status: response.status, responseBody });
        return response;
    };

    return { captured, fetcher };
};

const runStructuredOutput = async (label : string, schema : unknown) : Promise<void> => {
    const { captured, fetcher } = makeCapturingFetch();
    const openai = createOpenAI({ apiKey, fetch: fetcher });

    const agent = new MastraAgent({
        id:           'probe',
        name:         'probe',
        instructions: 'Return JSON.',
        model:        openai.responses('gpt-4.1')
    });

    let agentError : string | undefined;

    try {
        await agent.generate('Say hi. mandatory="hi", skip optional.', {
            structuredOutput: { schema: schema as never }
        });
    } catch (err) {
        agentError = err instanceof Error
            ? err.message
            : String(err);
    }

    const exchange = captured[0];

    console.log(`\n==== ${ label } ====`);
    console.log('HTTP status:', exchange?.status);
    console.log('Schema sent (text.format.schema):');
    console.log(JSON.stringify((exchange?.requestBody as { text ?: { format ?: { schema ?: unknown } } } | undefined)?.text?.format?.schema, null, 2));

    if (exchange?.status !== 200) {
        console.log('OpenAI error response:');
        console.log(JSON.stringify(exchange?.responseBody, null, 2));
    }

    if (agentError) {
        console.log('Agent error message:', agentError);
    }
};

const sharedShape = {
    mandatory: 'a required string',
    optional:  'an optional string'
};

const v3Schema = z3.object({
    mandatory: z3.string().describe(sharedShape.mandatory),
    optional:  z3.string().describe(sharedShape.optional).optional()
});

const v4Schema = z4.object({
    mandatory: z4.string().describe(sharedShape.mandatory),
    optional:  z4.string().describe(sharedShape.optional).optional()
});

await runStructuredOutput('zod v3 schema → mastra → OpenAI', v3Schema);
await runStructuredOutput('zod v4 schema → mastra → OpenAI', v4Schema);

console.log(`
==== SUMMARY ====

v3 path:  HTTP 400 — "'required' is required to be supplied and to be an array
          including every key in properties. Missing 'optional'." Standard JSON
          Schema produced by zod-to-json-schema has 'optional' NOT in 'required',
          which OpenAI strict-mode rejects.

v4 path:  HTTP 200 BUT the wire schema has 'optional' typed as
          ["string","number","boolean","null"] (the primitive any-or-null union).
          The LLM sometimes fills this with a number/boolean placeholder instead
          of a string or null, breaking downstream parse.

Both paths produce schemas that aren't safe for OpenAI strict mode. The bug lives
in @mastra/schema-compat/zod-to-json.ts: only the v4 path runs fixAnyOfNullable,
and even that doesn't convert .optional() → .nullable()+required (it just fills
empty {} with the primitive union).

The OpenAISchemaCompatLayer.processZodType has working .optional() → .nullable()
+ transform(null→undefined) logic for BOTH v3 and v4. But it's gated:

    shouldApply() {
        return !this.getModel().supportsStructuredOutputs && (...openai...);
    }

So it only runs for legacy non-structured-output models. Modern models bypass
it entirely.
`);
