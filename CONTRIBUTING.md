# Contributing

Thank you for considering a contribution!

This document explains how to set up the project locally, run tests and linters, update documentation, and send changes via pull requests.

---

## Quick start ✅

Detailed setup instructions are available here:

<https://marcalexiei.github.io/contribute/setup-pnpm-nvm.html>

To install dependencies and verify your environment:

```shell
pnpm install
pnpm run validate
```

`pnpm install` also installs the Git hooks (see **Git hooks** below).

---

## Run tests 🧪

```shell
pnpm test
```

---

## Linting & formatting 🔧

- Run [Oxlint](https://oxc.rs/docs/guide/usage/linter.html), and fix what it can:

```shell
pnpm run lint
pnpm run lint:fix
```

- Format with [Oxfmt](https://oxc.rs/docs/guide/usage/formatter.html):

```shell
pnpm run format
```

- Update the rules table and the headers of the rule pages, after changing the description or options of a rule:

```shell
pnpm run build:docs
```

- Lint the Markdown files, or check their external links too:

```shell
pnpm run lint:md
pnpm run lint:links
```

- Check that the published package resolves its types correctly, with `@arethetypeswrong/cli` over a `pnpm pack` tarball:

```shell
pnpm run build
pnpm run lint:publish
```

---

## Git hooks 🪝

[Lefthook](https://lefthook.dev) manages the hooks. The configuration is [`lefthook.yml`](./lefthook.yml).

| Hook         | What it runs                                           |
| ------------ | ------------------------------------------------------ |
| `pre-commit` | Oxfmt and Oxlint over the staged files, fixes restaged |
| `pre-push`   | `pnpm run typecheck` and `pnpm test`                   |

To skip the hooks for one command, use Git's own flag (`git commit --no-verify`).
For personal overrides, create a `lefthook-local.yml`; it is git-ignored.

---

## Commit rules & commit messages ✍️

We follow the commit rules described here:

<https://marcalexiei.github.io/contribute/commit-rules.html>

---

## Pull requests & workflow 🔁

- Fork the repository and create a branch with a descriptive name.
- Run `pnpm run validate`.
- Add a changeset with `pnpm changeset` when users are affected.
- Open a pull request against `main` and include a short description of the changes and the reasoning.

---

Thank you for helping improve the project — contributions are welcome!
