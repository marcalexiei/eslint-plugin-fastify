# fastify/require-hook-completion

📝 Require sync hooks to call `done`, return a promise or reply.

💼 This rule is enabled in the following configs: ✅ `recommended`, 🔒 `strict`.

<!-- end auto-generated rule header -->

## Why

Fastify waits until a hook is done. A sync hook that does nothing to say so makes the request hang, without an error. After an `onResponse` or `onTimeout` hook like this, the later hooks of the same kind never run.

## Wrong

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.addHook('onRequest', (request, reply) => {
  request.log.info('received');
});

fastify.addHook('preHandler', (request, reply) => {
  if (!request.headers.authorization) {
    reply.code(401).send();
  }
  // Every other request hangs
});
```

## Right

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.addHook('onRequest', (request, reply, done) => {
  request.log.info('received');
  done();
});

fastify.addHook('onRequest', async (request) => {
  request.log.info('received');
});
```

## Good to know

- A hook that sends only inside an `if` is reported. One that calls `done` in only some of its branches is not.
- It also reports `done` in the wrong place: `onSend`, `preSerialization`, `preParsing` and `onError` take it as the fourth parameter.
- Fastify instances and handlers are found with [heuristics](../../README.md#what-counts-as-a-fastify-instance), so some may be missed, and other code may be taken for them.

## Further reading

- [Request/Reply hooks](https://fastify.dev/docs/latest/Reference/Hooks/#requestreply-hooks)
- [Respond to a request from a hook](https://fastify.dev/docs/latest/Reference/Hooks/#respond-to-a-request-from-a-hook)
- [fastify#6513](https://github.com/fastify/fastify/issues/6513)
