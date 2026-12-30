# eslint-plugin-fastify

[![CI Status][CIBadge]][CIURL]
[![Code style: oxfmt][CodeStyleBadge]][CodeStyleURL]
[![Lint: oxlint][lintBadge]][lintURL]
[![Open issue tracker][issuesBadge]][issuesURL]

[CIBadge]: https://img.shields.io/github/actions/workflow/status/marcalexiei/eslint-plugin-fastify/ci.yml?style=for-the-badge&logo=github&event=push&label=CI
[CIURL]: https://github.com/marcalexiei/eslint-plugin-fastify/actions/workflows/ci.yml
[CodeStyleBadge]: https://img.shields.io/badge/code_style-oxfmt-32F3E9?style=for-the-badge&logo=oxc
[CodeStyleURL]: https://oxc.rs/docs/guide/usage/formatter.html
[lintBadge]: https://img.shields.io/badge/lint-oxlint-32F3E9?style=for-the-badge&logo=oxc
[lintURL]: https://oxc.rs/docs/guide/usage/linter.html
[issuesBadge]: https://img.shields.io/github/issues/marcalexiei/eslint-plugin-fastify.svg?style=for-the-badge
[issuesURL]: https://github.com/marcalexiei/eslint-plugin-fastify/issues

[Fastify](https://fastify.dev) rules for ESLint and Oxlint. No type information needed.

The rules describe Fastify 5.12 and later.

## Rules

<!-- begin auto-generated rules list -->

💼 Configurations enabled in.\
✅ Set in the `recommended` configuration.\
🔒 Set in the `strict` configuration.\
🔧 Automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/user-guide/command-line-interface#--fix).\
💡 Manually fixable by [editor suggestions](https://eslint.org/docs/latest/use/core-concepts#rule-suggestions).

### Mistakes

| Name                                                               | Description                                                             | 💼    | 🔧  | 💡  |
| :----------------------------------------------------------------- | :---------------------------------------------------------------------- | :---- | :-- | :-- |
| [no-empty-response-schema](docs/rules/no-empty-response-schema.md) | Disallow response objects without `properties`                          | ✅ 🔒 |     |     |
| [no-mix-async-callback](docs/rules/no-mix-async-callback.md)       | Disallow `done` in async hooks and plugins                              | ✅ 🔒 |     |     |
| [no-request-url-guard](docs/rules/no-request-url-guard.md)         | Disallow access checks based on `request.url`                           | ✅ 🔒 |     |     |
| [no-unsent-reply](docs/rules/no-unsent-reply.md)                   | Disallow returning or awaiting an unsent `reply`                        | ✅ 🔒 |     |     |
| [no-uppercase-header](docs/rules/no-uppercase-header.md)           | Disallow capital letters in request header names                        | ✅ 🔒 | 🔧  |     |
| [require-hook-completion](docs/rules/require-hook-completion.md)   | Require sync hooks to call `done`, return a promise or reply            | ✅ 🔒 |     |     |
| [require-return-reply](docs/rules/require-return-reply.md)         | Require async handlers and hooks to return or await the reply they send | ✅ 🔒 |     | 💡  |

### Schemas, only in `strict`

| Name                                                             | Description                                        | 💼  | 🔧  | 💡  |
| :--------------------------------------------------------------- | :------------------------------------------------- | :-- | :-- | :-- |
| [require-body-schema](docs/rules/require-body-schema.md)         | Require a `body` schema on routes that read a body | 🔒  |     |     |
| [require-response-schema](docs/rules/require-response-schema.md) | Require a `response` schema on every route         | 🔒  |     |     |

### Style, only in `strict`

| Name                                               | Description                                                   | 💼  | 🔧  | 💡  |
| :------------------------------------------------- | :------------------------------------------------------------ | :-- | :-- | :-- |
| [consistent-names](docs/rules/consistent-names.md) | Enforce consistent names for Fastify instances and parameters | 🔒  | 🔧  |     |
| [route-style](docs/rules/route-style.md)           | Enforce one way to declare routes                             | 🔒  | 🔧  |     |

<!-- end auto-generated rules list -->

## How it is tested

Every rule runs in ESLint 9, ESLint 10 and Oxlint, and the mistakes behind the rules run on real Fastify. The rules and fixes were also tried on more than 1,300 public projects.

## Install

Not on npm yet. To try it, pack it from the source and install the tarball in your project:

```bash
git clone https://github.com/marcalexiei/eslint-plugin-fastify
cd eslint-plugin-fastify
pnpm install && pnpm build && pnpm pack

# then, in your project
npm install -D <path>/eslint-plugin-fastify/eslint-plugin-fastify-0.0.0.tgz
```

## ESLint

```js
// eslint.config.js
import fastify from 'eslint-plugin-fastify';

export default [
  fastify.configs.recommended,
  {
    rules: {
      // Your own rules, and changes to these
      'fastify/route-style': 'error',
    },
  },
];
```

`fastify.configs.strict` adds the schema and style rules.

## Oxlint

```ts
// oxlint.config.ts
import fastify from 'eslint-plugin-fastify';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [fastify.configs.oxlintRecommended],
  rules: {
    // Your own rules, and changes to these
    'fastify/route-style': 'error',
  },
});
```

`fastify.configs.oxlintStrict` adds the schema and style rules. The configs without `oxlint` in their name are for ESLint only.

In `.oxlintrc.json`, add `"jsPlugins": ["eslint-plugin-fastify"]` and list the rules one by one, such as `"fastify/require-return-reply": "error"`.

Oxlint skips overlapping fixes: run `oxlint --fix` twice after changing `route-style`.

## What counts as a handler

A handler or hook does not have to be passed to an instance in the same file. In TypeScript, these types are enough:

- **Of the function:** `RouteHandlerMethod`, `RouteHandler`, `preHandlerHookHandler`, `preHandlerAsyncHookHandler` and similar
- **Of the options around it:** `RouteOptions`, `RouteShorthandOptions` and `RouteShorthandOptionsWithHandler`, also in an array
- **Of its parameters:** `async (request: FastifyRequest, reply: FastifyReply)`, or `(request: FastifyRequest, reply: FastifyReply, done: HookHandlerDoneFunction)`. An async function with `return false` or similar is taken for a helper

## What counts as a Fastify instance

A linter sees one file at a time and no types, so the plugin looks for any of these signs. The name does not matter, except in the last one.

- **Created here:** the result of `fastify()`, however it was imported or required, also in `this.app = fastify()`, or of a function in the same file that ends by returning it
- **Passed to a plugin:** the first parameter of a function given to `register()` or `fastify-plugin`, or typed as `FastifyPluginAsync` and similar
- **Passed to a helper:** `setup(app)`, when `setup` is in the same file
- **Typed:** `FastifyInstance`, a type named like it, such as `FastifyInstanceWithZod`, or one that stands for it in the same file, such as `type App = FastifyInstance`
- **Used like one:** something in the file calls it in a way that points to Fastify

  ```js
  export default async function (app) {
    app.addHook('onRequest', authenticate); // or decorateRequest(), setNotFoundHandler()…
    app.register(routes, { prefix: '/api' });
    app.get('/', { schema }, handler);
    app.get('/', async (request, reply) => {}); // `reply`, where Express has `res`
  }
  ```

- **Named `fastify`,** unless it holds something else, such as `express()`

Without any of these signs, the plugin misses the instance. The usual cases are an app created in another file, a plugin that calls its parameter something else, and a type such as `typeof app` or an imported `App`.

```js
const app = getApp(); // imported
app.get('/', async () => 'hello');

export default async function (app) {
  app.get('/', async () => 'hello');
}
```

Add the names your project uses, and these count too. It covers every variable with that name, also an Express `app` built in another file:

```js
export default [
  fastify.configs.recommended,
  { settings: { fastify: { instanceNames: ['fastify', 'app'] } } },
];
```
