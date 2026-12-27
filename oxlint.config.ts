import { baseConfig } from '@marcalexiei/oxlint-config/base';
import { nodeConfig } from '@marcalexiei/oxlint-config/node';
import { typescriptConfig } from '@marcalexiei/oxlint-config/typescript';
import { vitestConfig } from '@marcalexiei/oxlint-config/vitest';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [baseConfig, typescriptConfig, nodeConfig],

  env: {
    node: true,
  },

  options: {
    denyWarnings: true,
    typeCheck: true,
  },

  rules: {
    'no-continue': 'off',
    // Helpers take `sourceCode` first.
    'max-params': ['error', { max: 4 }],
    // The functions of the tracker call each other.
    'no-use-before-define': ['error', { functions: false }],
    // Nodes are compared with strings: `AST_NODE_TYPES` would be a runtime dependency.
    'typescript/no-unsafe-enum-assignment': 'off',
    'typescript/no-unsafe-enum-comparison': 'off',
  },

  overrides: [
    {
      files: ['**/*.spec.ts'],
      ...vitestConfig,
    },
    {
      files: ['tests/fastify.spec.ts'],
      rules: {
        // Fastify tells handlers and plugins apart by `async`.
        'typescript/require-await': 'off',
      },
    },
  ],
});
