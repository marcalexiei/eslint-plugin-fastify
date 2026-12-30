import { defineConfig } from '@marcalexiei/oxfmt-config';
import type { Rule } from 'eslint';
import type { GenerateOptions } from 'eslint-doc-generator';
import { format } from 'oxfmt';

async function formatMarkdown(content: string): Promise<string> {
  const { code } = await format('docs.md', content, defineConfig());
  return code;
}

function sectionOf([name, rule]: readonly [string, unknown]): string {
  if ((rule as Rule.RuleModule).meta?.type === 'problem') {
    return 'Mistakes';
  }
  return name.endsWith('-schema') ? 'Schemas, only in `strict`' : 'Style, only in `strict`';
}

const config: GenerateOptions = {
  // The same rules as `recommended` and `strict`.
  ignoreConfig: ['oxlintRecommended', 'oxlintStrict'],
  ruleListSplit: (rules) =>
    ['Mistakes', 'Schemas, only in `strict`', 'Style, only in `strict`'].map((title) => ({
      title,
      rules: rules.filter((rule) => sectionOf(rule) === title),
    })),
  postprocess: formatMarkdown,
};

export default config;
