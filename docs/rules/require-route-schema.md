# fastify/require-route-schema

📝 Require a `schema` on every route.

💼 This rule is enabled in the 🔒 `strict` config.

<!-- end auto-generated rule header -->

## Why

Without a `schema`, Fastify does not [validate the input](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/#validation) of a route, [serializes its response](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/#serialization) more slowly, and `@fastify/swagger` cannot describe it.

## Wrong

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.post('/users', async (request) => createUser(request.body));
fastify.post('/teams', { preHandler: requireAdmin }, createTeam);
```

## Right

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.post('/teams', { schema: { body: teamSchema }, preHandler: requireAdmin }, createTeam);
```

## Good to know

- Not in `recommended`: it is a convention.
- It only asks for a `schema`, whatever is in it. To ask for its parts, use [`require-body-schema`](./require-body-schema.md) and [`require-response-schema`](./require-response-schema.md).
- Options built elsewhere may have a schema, so `get(url, name)` and `{ ...options }` are not reported, unless `name` is a function in the same file, or a `const` object that nothing changes.

## Further reading

- [Validation and Serialization](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/)
- [@fastify/swagger route options](https://github.com/fastify/fastify-swagger#route-options)
