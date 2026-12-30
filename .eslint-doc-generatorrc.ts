import { defineConfig } from '@marcalexiei/oxfmt-config';
import type { Rule } from 'eslint';
import type { GenerateOptions } from 'eslint-doc-generator';
import { format } from 'oxfmt';

const HEADER_END = '<!-- end auto-generated rule header -->';
const HEURISTICS =
  '🔍 This rule finds Fastify code with [heuristics](../../README.md#what-counts-as-a-fastify-instance), so it may miss some, or take other code for it.';

async function postprocess(content: string): Promise<string> {
  const withNotice = content.replace(HEADER_END, `${HEURISTICS}\n\n${HEADER_END}`);
  const { code } = await format('docs.md', withNotice, defineConfig());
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
  postprocess,
};

export default config;
