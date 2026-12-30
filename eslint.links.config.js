import { defineConfig } from 'eslint/config';

import base from './eslint.config.js';

// Apart, so that a site that is down cannot fail the CI.
const config = defineConfig(base, {
  files: ['**/*.md'],
  rules: {
    'markdown-links/no-dead-urls': [
      'error',
      // GitHub adds `user-content-` to the ids of headings, so every section looks missing.
      { allowedAnchors: { '/^https:\\/\\/github\\.com\\//u': '/./u' } },
    ],
  },
});

export default config;
