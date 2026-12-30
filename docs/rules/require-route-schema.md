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

## Options

`require`: the parts each schema must have. By default only `schema` itself is required.

```json
{ "fastify/require-route-schema": ["error", { "require": ["body", "params", "response"] }] }
```

Some parts are only asked where they make sense:

| Part       | Asked on                                                    |
| ---------- | ----------------------------------------------------------- |
| `body`     | `POST`, `PUT` and `PATCH`, unless the handler reads no body |
| `params`   | URLs with a `:param`                                        |
| `response` | Every method except `HEAD`, `OPTIONS` and `TRACE`           |
| Any other  | Every route, such as `tags` or `operationId`                |

An empty part, such as `response: {}`, counts as missing: it has no effect.

A route with several methods needs a `body` only if all of them do: Fastify refuses a `body` schema on `GET`, `HEAD` and `TRACE`.

## Good to know

- Not in `recommended`: it is a convention.
- Options built elsewhere may have a schema, so `get(url, name)` and `{ ...options }` are not reported, unless `name` is a function in the same file, or a `const` object that nothing changes. The same goes for the parts of a schema built elsewhere.
- The rule sees that a handler reads no `body` only when it is written in the route and does not pass `request` on. Elsewhere, disable the rule on routes such as `POST /logout`.
- No `body` is asked for uploads read with `request.file()`: `request.body` is empty there, so a schema would refuse them.
- `querystring` in `require` is asked even on routes that read no query: the rule cannot tell.

## Further reading

- [Validation and Serialization](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/)
- [@fastify/swagger route options](https://github.com/fastify/fastify-swagger#route-options)
