# Mastra bug repro: `createTool` type signature rejects valid runtime inputs

`createTool({ inputSchema })` types `inputSchema` as `SchemaWithValidation<T> = ZodLikeSchema<T>` (requires `.parse` and `.safeParse` methods). But at runtime, mastra calls `asSchema(sdkTool.inputSchema)` from `@ai-sdk/provider-utils`, which accepts `FlexibleSchema<T> = Schema | LazySchema | ZodSchema | StandardSchema`.

The result: passing a `Schema` (e.g. one returned by `jsonSchema()` from `@ai-sdk/provider-utils`) works correctly at runtime — but TypeScript rejects it. Users have to cast `as never` to bypass the type error, even though the runtime is identical.

## Run

```sh
npm install
npm run repro   # runs tsc --noEmit
```

The `@ts-expect-error` shows the type error. Removing the cast on `toolWithCast` would also produce one.

## Suggested fix

Widen `inputSchema?` (and `outputSchema?`) on `Tool` / `createTool` to accept the same `FlexibleSchema` type that `asSchema()` accepts. Pure DX improvement — runtime is unchanged.

This is the escape hatch that lets users work around schema-compat bugs (see related issue on OpenAI strict mode) by pre-rendering JSON Schema themselves and passing it directly. Right now they have to `as never` to do so.
