import { spawnSync } from 'node:child_process';
import {
  cpSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const root = path.join(import.meta.dirname, '..');

const PLUGIN = `export default async function (server, options, done) {
  server.get('/', async (request, reply) => { reply.send('x') })
}`;

function lint(cwd: string, files: Record<string, string>): Array<string> {
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(path.join(cwd, name), content);
  }
  const { stdout } = spawnSync(
    path.join(root, 'node_modules/.bin/oxlint'),
    ['--format=json', ...Object.keys(files).filter((name) => /\.[jt]s$/.test(name))],
    { cwd, encoding: 'utf8' },
  );
  const { diagnostics } = JSON.parse(stdout) as {
    diagnostics: Array<{ code: string; message: string }>;
  };
  return diagnostics.map(({ code, message }) => code || message).toSorted();
}

describe('types', () => {
  it('do not import a linter, which may not be installed', () => {
    const files = globSync('dist/**/*.d.mts', { cwd: root });
    const types = files.map((file) => readFileSync(path.join(root, file), 'utf8'));
    expect(files).not.toHaveLength(0);
    expect(types.join('\n')).not.toMatch(/['"](?:eslint|oxlint|@typescript-eslint)\b/);
  });
});

describe('oxlint CLI', () => {
  let cwd: string;

  /** A project with this plugin and Oxlint, but without ESLint. */
  beforeEach(() => {
    cwd = mkdtempSync(path.join(tmpdir(), 'fastify-lint-'));
    const installed = path.join(cwd, 'node_modules/eslint-plugin-fastify');
    mkdirSync(installed, { recursive: true });
    for (const name of ['dist', 'package.json']) {
      cpSync(path.join(root, name), path.join(installed, name), { recursive: true });
    }
    symlinkSync(path.join(root, 'node_modules/oxlint'), path.join(cwd, 'node_modules/oxlint'));
  });

  afterEach(() => {
    rmSync(cwd, { recursive: true });
  });

  it('runs the rules, settings included', () => {
    const config = {
      plugins: [],
      categories: { correctness: 'off' },
      jsPlugins: ['eslint-plugin-fastify'],
      settings: { fastify: { instanceNames: ['server'] } },
      rules: {
        'fastify/no-mix-async-callback': 'error',
        'fastify/require-return-reply': 'error',
      },
    };
    expect(
      lint(cwd, { '.oxlintrc.json': JSON.stringify(config), 'plugin.ts': PLUGIN }),
    ).toStrictEqual(['fastify(no-mix-async-callback)', 'fastify(require-return-reply)']);
  });

  it('extends a config, which passes a type-aware lint without ESLint', () => {
    const config = `import fastify from 'eslint-plugin-fastify';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [fastify.configs.oxlintRecommended],
  plugins: ['typescript'],
  categories: { correctness: 'off' },
  options: { typeAware: true, typeCheck: true },
  rules: { 'fastify/no-mix-async-callback': 'off' },
  overrides: [
    {
      files: ['oxlint.config.ts'],
      rules: {
        'typescript/no-unsafe-assignment': 'error',
        'typescript/no-unsafe-member-access': 'error',
      },
    },
  ],
});`;
    const tsconfig = { compilerOptions: { module: 'NodeNext', strict: true, types: [] } };
    expect(
      lint(cwd, {
        'package.json': '{ "type": "module" }',
        'tsconfig.json': JSON.stringify(tsconfig),
        'oxlint.config.ts': config,
        'plugin.js': PLUGIN.replace('server, options', 'fastify, options').replace(
          'server.',
          'fastify.',
        ),
      }),
    ).toStrictEqual(['fastify(require-return-reply)']);
  });

  it('leaves the plugins of Oxlint as they are', () => {
    const files = {
      'package.json': '{ "type": "module" }',
      'oxlint.config.ts': `import fastify from 'eslint-plugin-fastify';

export default { plugins: [], extends: [fastify.configs.oxlintRecommended] };`,
      'list.js': 'export const list = new Array(5);',
    };
    expect(lint(cwd, files)).toStrictEqual([]);
    const withDefaults = files['oxlint.config.ts'].replace('plugins: [],', '');
    expect(lint(cwd, { ...files, 'oxlint.config.ts': withDefaults })).toStrictEqual([
      'unicorn(no-new-array)',
    ]);
  });
});
