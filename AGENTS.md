# AGENTS.md

Instructions for any coding agent working in this repo.
`CLAUDE.md` is a symlink to this file.

## Repository overview

`eslint-plugin-fastify` finds mistakes in code that uses [Fastify](https://fastify.dev), in ESLint and in Oxlint.
Its setup follows [eslint-plugin-stylelint-plugin](https://github.com/marcalexiei/eslint-plugin-stylelint-plugin), with Oxlint and Oxfmt instead of ESLint and Prettier.

## Common commands

```bash
pnpm build          # tsdown, ESM only, to dist/
pnpm build:docs     # build, then update the rules table and the headers of the rule pages
pnpm test           # run the test suite
pnpm test:coverage  # run it with coverage + thresholds
pnpm test:cli       # run the built plugin in the Oxlint CLI (needs a build first)
pnpm typecheck      # tsc
pnpm lint           # oxlint, with type checking
pnpm lint:docs      # check that build:docs has nothing to update (needs a build first)
pnpm lint:md        # eslint, only for Markdown
pnpm lint:links     # lint:md, plus every external link (needs the network)
pnpm lint:knip      # unused code and dependencies
pnpm lint:publish   # attw over the packed tarball (needs a build first)
pnpm format         # oxfmt
pnpm validate       # everything above, except lint:links
```

## Architecture

| File                  | Contents                                                                      |
| --------------------- | ----------------------------------------------------------------------------- |
| `src/index.ts`        | the plugin, with the `recommended` and `strict` configs                       |
| `src/tracker.ts`      | finds Fastify instances, and what each function is for: plugin, hook, handler |
| `src/usage.ts`        | the calls that point to Fastify, whatever the name                            |
| `src/annotations.ts`  | the TypeScript types that name an instance or a plugin                        |
| `src/members.ts`      | the values of `this.app`                                                      |
| `src/resolver.ts`     | caches answers that depend on each other                                      |
| `src/roles.ts`        | the parameters Fastify passes to each kind of function                        |
| `src/rename.ts`       | renames a variable without changing what the code does                        |
| `src/scope.ts`        | what a name refers to: its variable, its module, the function it runs in      |
| `src/reply.ts`        | the chains of calls on `reply` and on other parameters                        |
| `src/objects.ts`      | the properties of an object literal                                           |
| `src/route-schema.ts` | the schema of a route, and its parts                                          |
| `src/statements.ts`   | the statements around another one                                             |
| `src/define-rule.ts`  | the slice of the rule API that ESLint and Oxlint share                        |
| `src/rules/*.ts`      | one rule each                                                                 |

- Rules cannot use type information: Oxlint does not give it to plugins.
- Published code has no runtime dependencies, so node types are compared with strings instead of `AST_NODE_TYPES`.
- `eslint` and `oxlint` are optional peers. Import only types from them.
- Add a member to `define-rule.ts` only if both linters provide it.

## Rules

A rule must earn its place: back it with the Fastify docs, an issue, or a bug in real code, and link it under "Further reading" in the page of the rule.
Check what Fastify really does with a script before you write the message.

`tests/rules.spec.ts` runs every case in both linters. Add a valid and an invalid case for each change.
`tests/fastify.spec.ts` runs the mistake behind each rule on real Fastify.
Each rule has a page in `docs/rules`. `tests/docs.spec.ts` lints its examples, and checks its links to the Fastify docs.
`eslint-doc-generator` writes the table in the README and the header of each page: run `pnpm build:docs` after adding a rule.
The plugin stays small: no rule for what Fastify or TypeScript already reports. Style rules stay out of `recommended`: list them in `OPT_IN`.

## Changesets

Every change that users can notice needs a `.changeset/<adjective-noun-verb>.md` file: a conventional-commits title (`feat:`, `fix:`, …, as `pnpm lint:changesets` checks) plus at most one short sentence.

## Code style

- Keep the README short.
- Comments say why, in one line where possible. Prefer no comment to one that restates the code.
- Coverage thresholds in `vitest.config.ts` only go up.
