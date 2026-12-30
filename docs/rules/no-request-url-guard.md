# fastify/no-request-url-guard

📝 Disallow access checks based on `request.url`.

💼 This rule is enabled in the following configs: ✅ `recommended`, 🔒 `strict`.

<!-- end auto-generated rule header -->

## Why

[`request.url`](https://fastify.dev/docs/latest/Reference/Request/#url) is what the client sent, before Fastify decodes it to find the route. That gives two ways around a check:

- **Encoding:** `/%61dmin` reaches the route `/admin`, but does not start with `/admin`.
- **Query string:** `/admin?/public` includes `/public`.

[`request.routeOptions.url`](https://fastify.dev/docs/latest/Reference/Request/#routeoptions) is the URL of the route itself, however the client wrote it.

## Wrong

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.addHook('onRequest', async (request, reply) => {
  if (!request.url.startsWith('/admin')) return;
  if (!request.headers.authorization) return reply.code(401).send();
});
```

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.addHook('onRequest', async (request, reply) => {
  if (request.url.includes('/public')) return;
  if (!request.headers.authorization) return reply.code(401).send();
});
```

## Right

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.addHook('onRequest', async (request, reply) => {
  if (!request.routeOptions.url?.startsWith('/admin')) return;
  if (!request.headers.authorization) return reply.code(401).send();
});
```

Or without comparing URLs: a hook only runs for the routes of its own plugin.

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.register(
  async (admin) => {
    admin.addHook('onRequest', async (request, reply) => {
      if (!request.headers.authorization) return reply.code(401).send();
    });
    admin.get('/users', async () => []);
  },
  { prefix: '/admin' },
);
```

## Good to know

- Exceptions are fine and are not reported: with `if (request.url.startsWith('/health')) return`, an encoded URL is still checked.
- The rule looks at hooks that answer 401 or 403, or that call `authenticate()`, `jwtVerify()`, `basicAuth()` or `verifyBearerAuth()`.
- The route may have a check of its own. The rule cannot see it, and reports the hook anyway.
- On a wildcard route, `routeOptions.url` is the pattern, not the path: `/*` for `@fastify/static` without a prefix, `/files/*` with one. Comparing `/*` with `/admin` skips the check, so give those files a prefix of their own, or put the hook in the plugin that registers them, as above.
- `routeOptions.url` has the prefix and the parameters of the route, such as `/admin/:id`. It is `undefined` when no route was found.
- Fastify instances and handlers are found with [heuristics](../../README.md#what-counts-as-a-fastify-instance), so some may be missed, and other code may be taken for them.

## Further reading

- [Security note on `request`](https://fastify.dev/docs/latest/Reference/Request/#introduction)
- [Scope of a hook](https://fastify.dev/docs/latest/Reference/Hooks/#scope)
- [fastify#7338](https://github.com/fastify/fastify/pull/7338)
