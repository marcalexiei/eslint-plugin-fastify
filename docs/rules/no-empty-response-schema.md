# fastify/no-empty-response-schema

📝 Disallow response objects without `properties`.

💼 This rule is enabled in the following configs: ✅ `recommended`, 🔒 `strict`.

<!-- end auto-generated rule header -->

## Why

Fastify sends only what the response schema lists. `{ type: 'object' }` lists nothing, so the client always gets `{}`, without an error or a warning.

## Wrong

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.get(
  '/user',
  { schema: { response: { 200: { type: 'object' } } } },
  async () => ({ id: 1 }), // sends {}
);
```

## Right

```js
import Fastify from 'fastify';

const fastify = Fastify();

const user = { type: 'object', properties: { id: { type: 'integer' } } };

fastify.get('/user', { schema: { response: { 200: user } } }, async () => ({ id: 1 }));
fastify.get(
  '/meta',
  { schema: { response: { 200: { type: 'object', additionalProperties: true } } } },
  async () => ({ any: 'thing' }),
);
```

## Good to know

- `additionalProperties: true` sends everything the handler returns, also what should stay private.
- `properties: {}` and `additionalProperties: false` say that the object is empty on purpose, so they are not reported.
- Files that mention `serializerCompiler` are not checked: another serializer may keep everything. If it is set in another file, turn this rule off.
- Schemas in a variable are not checked.
- Fastify instances and handlers are found with [heuristics](../../README.md#what-counts-as-a-fastify-instance), so some may be missed, and other code may be taken for them.

## Further reading

- [Serialization](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/#serialization)
- [Additional properties](https://github.com/fastify/fast-json-stringify#additional-properties), in fast-json-stringify
