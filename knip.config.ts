import type { KnipConfig } from 'knip';

export default {
  entry: ['eslint-doc-generator.config.ts', 'e2e/*.spec.ts'],
} satisfies KnipConfig;
