# fastify/require-return-reply

📝 Require async handlers and hooks to return or await the reply they send.

💼 This rule is enabled in the following configs: ✅ `recommended`, 🔒 `strict`.

💡 This rule is manually fixable by [editor suggestions](https://eslint.org/docs/latest/use/core-concepts#rule-suggestions).

<!-- end auto-generated rule header -->

## Why

Fastify waits for the promise of an async function, not for `reply.send()`. If the reply is neither returned nor awaited, Fastify can carry on before it is sent: after a 401 in a hook, the route handler still runs.

Whether it happens depends on the other hooks of the app, so adding a plugin can expose it. Fastify only logs a warning.

## Wrong

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.addHook('onRequest', async (request, reply) => {
  if (!request.headers.authorization) {
    reply.code(401).send({ error: 'Unauthorized' });
  }
});

fastify.get('/users/:id', async (request, reply) => {
  const user = await findUser(request.params.id);
  if (!user) {
    reply.code(404).send();
  }
  return user;
});
```

## Right

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.addHook('onRequest', async (request, reply) => {
  if (!request.headers.authorization) {
    return reply.code(401).send({ error: 'Unauthorized' });
  }
});

fastify.get('/users/:id', async (request, reply) => {
  const user = await findUser(request.params.id);
  if (!user) {
    return reply.code(404).send();
  }
  return user;
});
```

## Good to know

- The suggestion is `return` for a guard, and `await` elsewhere. There is none where neither is safe, such as in a loop with another `send()` after it.
- A reply sent from a nested callback is fine when the function also has `return reply` or `await reply`.
- Fastify instances and handlers are found with [heuristics](../../README.md#what-counts-as-a-fastify-instance), so some may be missed, and other code may be taken for them.

## Further reading

- [Respond to a request from a hook](https://fastify.dev/docs/latest/Reference/Hooks/#respond-to-a-request-from-a-hook)
- [Async Await in routes](https://fastify.dev/docs/latest/Reference/Routes/#async-await)
- [fastify#4374](https://github.com/fastify/fastify/issues/4374), [fastify#4911](https://github.com/fastify/fastify/issues/4911), [fastify#6682](https://github.com/fastify/fastify/issues/6682) and [fastify#7090](https://github.com/fastify/fastify/issues/7090)
