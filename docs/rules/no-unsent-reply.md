# fastify/no-unsent-reply

📝 Disallow returning or awaiting an unsent `reply`.

💼 This rule is enabled in the following configs: ✅ `recommended`, 🔒 `strict`.

<!-- end auto-generated rule header -->

## Why

`reply.code()` does not send anything. When an async function returns an unsent reply, Fastify waits for it to be sent later. The request hangs, without an error or a log line.

## Wrong

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.delete('/users/:id', async (request, reply) => {
  await removeUser(request.params.id);
  return reply.code(204);
});
```

## Right

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.delete('/users/:id', async (request, reply) => {
  await removeUser(request.params.id);
  return reply.code(204).send();
});
```

## Good to know

- A reply stored in a variable or passed to another function is not reported: it may be sent there.
- Fastify instances and handlers are found with [heuristics](../../README.md#what-counts-as-a-fastify-instance), so some may be missed, and other code may be taken for them.

## Further reading

- [Promise resolution](https://fastify.dev/docs/latest/Reference/Routes/#promise-resolution)
- [fastify#5466](https://github.com/fastify/fastify/issues/5466)
