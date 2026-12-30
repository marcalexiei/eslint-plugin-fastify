# fastify/no-uppercase-header

📝 Disallow capital letters in request header names.

💼 This rule is enabled in the following configs: ✅ `recommended`, 🔒 `strict`.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

<!-- end auto-generated rule header -->

## Why

Node.js lowercases the names of request headers, whatever the client sent. A name with capital letters always gives `undefined`.

## Wrong

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.get('/', async (request) => {
  return findKey(request.headers['X-Api-Key']);
});
```

## Right

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.get('/', async (request) => {
  return findKey(request.headers['x-api-key']);
});
```

## Good to know

- Not reported when the file sets that name itself on a `headers` object, such as `request.headers['X-User'] = user`.
- Fastify instances and handlers are found with [heuristics](../../README.md#what-counts-as-a-fastify-instance), so some may be missed, and other code may be taken for them.

## Further reading

- [Header name case](https://fastify.dev/docs/latest/Reference/Validation-and-Serialization/#header-name-case)
- [`message.headers`](https://nodejs.org/api/http.html#messageheaders), in Node.js
