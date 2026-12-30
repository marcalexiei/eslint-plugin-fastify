import markdown from '@eslint/markdown';
import { configs as markdownLinks } from 'eslint-plugin-markdown-links';
import { defineConfig } from 'eslint/config';

// Only for Markdown, which Oxlint cannot lint.
const config = defineConfig({
  files: ['**/*.md'],
  extends: [markdown.configs.recommended, markdownLinks.recommended],
  language: 'markdown/gfm',
  languageOptions: { frontmatter: 'yaml' },
});

export default config;
