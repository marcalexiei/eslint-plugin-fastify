# fastify/route-style

📝 Enforce one way to declare routes.

💼 This rule is enabled in the 🔒 `strict` config.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

<!-- end auto-generated rule header -->

## Why

Fastify has several ways to declare the same route. This rule keeps one per project. The default is the shorthand, as in most Fastify projects and the official templates.

## Wrong

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.route({ method: 'GET', url: '/users', schema, handler: listUsers });

fastify.get('/teams', { schema, handler: listTeams });
```

## Right

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.get('/users', { schema }, listUsers);

fastify.route({ method: ['GET', 'POST'], url: '/search', handler: search });
```

## Options

- `'shorthand'` (default): `fastify.get(url, options, handler)`. `route()` stays allowed for several methods at once.
- `'route'`: `fastify.route({ method, url, handler })`. `all()` stays allowed.

```json
{ "fastify/route-style": ["error", "route"] }
```

## Good to know

- Not in `recommended`: it is a convention.
- Not fixed where a comment would be lost, or where the result could mean something else.
- The fix puts the options on one line, so run a formatter after it. With Oxlint, run `oxlint --fix` twice: it skips overlapping fixes.
- Fastify instances and handlers are found with [heuristics](../../README.md#what-counts-as-a-fastify-instance), so some may be missed, and other code may be taken for them.

## Further reading

- [Shorthand declaration](https://fastify.dev/docs/latest/Reference/Routes/#shorthand-declaration)
- [Full declaration](https://fastify.dev/docs/latest/Reference/Routes/#full-declaration)
