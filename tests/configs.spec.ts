import { Linter } from 'eslint';
import { defineConfig as defineEslintConfig } from 'eslint/config';
import { defineConfig as defineOxlintConfig } from 'oxlint';
import { describe, expect, it } from 'vitest';

import plugin from '../src/index.ts';

const { recommended, strict, oxlintRecommended, oxlintStrict } = plugin.configs;

// `tsc` checks these against the types of both linters.
describe('configs', () => {
  it('fit ESLint', () => {
    const configs = [
      defineEslintConfig([recommended]),
      defineEslintConfig({ plugins: { fastify: plugin }, extends: ['fastify/strict'] }),
    ];
    for (const config of configs) {
      expect(new Linter().verify('', config)).toStrictEqual([]);
    }
  });

  it('fit Oxlint, which cannot read circular objects', () => {
    const config = defineOxlintConfig({ extends: [oxlintRecommended, oxlintStrict] });
    expect(() => JSON.stringify(config)).not.toThrow();
  });

  it('have the same rules for both', () => {
    expect(oxlintRecommended.rules).toStrictEqual(recommended.rules);
    expect(oxlintStrict.rules).toStrictEqual(strict.rules);
  });
});
