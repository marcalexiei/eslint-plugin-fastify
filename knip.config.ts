import type { KnipConfig } from 'knip';

export default {
  entry: ['.eslint-doc-generatorrc.ts', 'e2e/*.spec.ts'],
} satisfies KnipConfig;
