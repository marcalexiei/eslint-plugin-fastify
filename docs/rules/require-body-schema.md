# fastify/require-body-schema

📝 Require a `body` schema on routes that read a body.

💼 This rule is enabled in the 🔒 `strict` config.

<!-- end auto-generated rule header -->

## Why

Without a `body` schema, Fastify passes on any body it can parse, so the handler has to check it. With one, it answers 400 to a request that does not match, unless you change that.

## Wrong

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.post('/users', async (request) => createUser(request.body));
```

## Right

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.post('/users', { schema: { body: userSchema } }, async (request) =>
  createUser(request.body),
);
```

## Good to know

- Not in `recommended`: the handler may check the body itself.
- Only `POST`, `PUT` and `PATCH` are checked. A route with several methods needs a `body` only if all of them are: Fastify refuses a `body` schema on `GET`, `HEAD` and `TRACE`.
- Routes whose handler reads no body are skipped, when the handler is in the same file and does not pass `request` on. Elsewhere, disable the rule on routes such as `POST /logout`.
- No `body` is asked for uploads read with `request.file()`: `request.body` is empty there, so a schema would refuse them.
- An empty schema, `body: {}`, counts as missing: it accepts anything.
- Options from another file may have a schema, so they are not reported.
- Fastify instances and handlers are found with [heuristics](../../README.md#what-counts-as-a-fastify-instance), so some may be missed, and other code may be taken for them.

## Further reading

- [Validation](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/#validation)
- [The rule of the same name](https://github.com/araujogui/eslint-plugin-fastify/blob/main/docs/rules/require-body-schema.md) in `araujogui/eslint-plugin-fastify`, which gave the idea and uses type information
