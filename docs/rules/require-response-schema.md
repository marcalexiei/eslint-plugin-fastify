# fastify/require-response-schema

📝 Require a `response` schema on every route.

💼 This rule is enabled in the 🔒 `strict` config.

<!-- end auto-generated rule header -->

## Why

With a `response` schema, Fastify sends only the properties it lists, and serializes them faster. Without one, a field such as `passwordHash` is sent too.

## Wrong

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.get('/users/:id', async (request) => findUser(request.params.id));
```

## Right

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.get('/users/:id', { schema: { response: { 200: userSchema } } }, async (request) =>
  findUser(request.params.id),
);
```

## Good to know

- Not in `recommended`: a route without one works, and may have nothing to hide.
- `HEAD`, `OPTIONS`, `TRACE` and WebSocket routes are not checked.
- An empty schema, `response: {}`, counts as missing: it has no effect.
- Options from another file may have a schema, so they are not reported.
- Fastify instances and handlers are found with [heuristics](../../README.md#what-counts-as-a-fastify-instance), so some may be missed, and other code may be taken for them.

## Further reading

- [Serialization](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/#serialization)
- [The rule of the same name](https://github.com/araujogui/eslint-plugin-fastify/blob/main/docs/rules/require-response-schema.md) in `araujogui/eslint-plugin-fastify`, which gave the idea and uses type information
