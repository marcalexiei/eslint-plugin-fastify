# fastify/no-mix-async-callback

📝 Disallow `done` in async hooks and plugins.

💼 This rule is enabled in the following configs: ✅ `recommended`, 🔒 `strict`.

🔍 This rule finds Fastify code with [heuristics](../../README.md#what-counts-as-a-fastify-instance), so it may miss some, or take other code for it.

<!-- end auto-generated rule header -->

## Why

An async function ends when its promise settles, so it cannot use `done` too. Fastify throws at startup, except in two cases that fail silently:

- a single hook in the options of a route
- `onClose` and `preClose`, which make `close()` hang

## Wrong

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.addHook('preHandler', async (request, reply, done) => {
  request.user = await findUser(request);
  done();
});
```

## Right

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.addHook('preHandler', async (request, reply) => {
  request.user = await findUser(request);
});
```

## Further reading

- [Hooks](https://fastify.dev/docs/latest/Reference/Hooks/#hooks)
- [Plugins cannot mix callback/promise API](https://fastify.dev/docs/latest/Guides/Migration-Guide-V5/#plugins-cannot-mix-callbackpromise-api-anymore)
- [fastify#4434](https://github.com/fastify/fastify/issues/4434)
