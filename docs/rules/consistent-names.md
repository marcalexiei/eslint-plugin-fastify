# fastify/consistent-names

📝 Enforce consistent names for Fastify instances and parameters.

💼 This rule is enabled in the 🔒 `strict` config.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

<!-- end auto-generated rule header -->

## Why

With one name for each thing, code can move between files unchanged. `reply` instead of `res` also shows that this is not Express.

## Wrong

```js
import Fastify from 'fastify';

const server = Fastify();

server.get('/users', async (request, res) => res.send(users));
```

## Right

```js
import Fastify from 'fastify';

const fastify = Fastify();

fastify.get('/users', async (request, reply) => reply.send(users));

// Another name is fine where one of the usual ones is taken
fastify.register(async (child) => {
  child.addHook('onRequest', authenticate);
});
```

## Options

The names to accept, each as a list. The fix uses the first one that is free.

| Option     | Default                                                               |
| ---------- | --------------------------------------------------------------------- |
| `instance` | the names in the `instanceNames` setting (`fastify`), and `app`       |
| `options`  | `options`, `opts`                                                     |
| `request`  | `request`, `req`                                                      |
| `reply`    | `reply`                                                               |
| `payload`  | `payload`                                                             |
| `error`    | `error`, `err`                                                        |
| `done`     | `done`                                                                |
| `socket`   | `socket`, the first parameter of a `@fastify/websocket` route handler |

An option you leave out keeps its default, and an empty list accepts any name.

```json
{ "fastify/consistent-names": ["error", { "instance": ["app"], "request": ["req"] }] }
```

## Good to know

- Not in `recommended`: it is a convention.
- `_reply` counts as `reply`.
- Parameters are checked in plugins, hooks, handlers and error handlers. Other functions only have their instance checked.
- The plugin uses the names `fastify` and `reply` to recognise Fastify. If you choose another name than `fastify`, add it to the [`instanceNames` setting](../../README.md#what-counts-as-a-fastify-instance) too.
- Not fixed where the variable is exported, where the new name would mean something else, or where the old name belongs to another parameter: `done` for the error may be a mistake.
- Fastify instances and handlers are found with [heuristics](../../README.md#what-counts-as-a-fastify-instance), so some may be missed, and other code may be taken for them.

## Further reading

- [Shorthand routes](https://fastify.dev/docs/latest/Reference/Routes/#shorthand-declaration)
- [Request/Reply hooks](https://fastify.dev/docs/latest/Reference/Hooks/#requestreply-hooks)
