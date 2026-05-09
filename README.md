# mastra-bug-repros

Minimal reproductions of bugs filed against [mastra-ai/mastra](https://github.com/mastra-ai/mastra).

Each subdirectory is a self-contained repro. `cd` into one, `npm install`, then `npm run repro`.

| Subdirectory | Issue |
|---|---|
| [`openai-strict-mode/`](./openai-strict-mode/) | Mastra's `zodToJsonSchema` produces schemas that fail OpenAI strict mode (HTTP 400 for v3, type mangling for v4). |
| [`createtool-type-signature/`](./createtool-type-signature/) | `createTool({ inputSchema })` rejects `Schema` objects in its TypeScript signature, even though `asSchema()` accepts them at runtime. |
