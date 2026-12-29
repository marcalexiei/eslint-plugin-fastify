import { defineConfig } from '@marcalexiei/oxfmt-config';
import type { GenerateOptions } from 'eslint-doc-generator';
import { format } from 'oxfmt';

async function formatMarkdown(content: string): Promise<string> {
  const { code } = await format('docs.md', content, defineConfig());
  return code;
}

const config: GenerateOptions = {
  // The same rules as `recommended` and `strict`.
  ignoreConfig: ['oxlintRecommended', 'oxlintStrict'],
  ruleListSplit: (rules) =>
    [
      { title: 'Mistakes', type: 'problem' },
      { title: 'Style, only in `strict`', type: 'suggestion' },
    ].map(({ title, type }) => ({
      title,
      rules: rules.filter(([, rule]) => typeof rule === 'object' && rule.meta.type === type),
    })),
  postprocess: formatMarkdown,
};

export default config;
