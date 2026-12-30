import path from 'node:path';

import { defineConfig } from '@marcalexiei/oxfmt-config';
import type { Rule } from 'eslint';
import type { GenerateOptions } from 'eslint-doc-generator';
import { format } from 'oxfmt';

import plugin from './src/index.ts';

const HEADER_END = '<!-- end auto-generated rule header -->';
const HEURISTICS =
  '🔍 This rule finds Fastify code with [heuristics](../../README.md#what-counts-as-a-fastify-instance), so it may miss some, or take other code for it.';

const rulesByName = new Map(Object.entries(plugin.rules));

/** Adds the note to the header, which was just written again from the meta of the rule. */
async function postprocess(content: string, file: string): Promise<string> {
  const rule = rulesByName.get(path.basename(file, '.md'));
  const page = rule?.meta.docs.heuristics
    ? content.replace(HEADER_END, `${HEURISTICS}\n\n${HEADER_END}`)
    : content;
  const { code } = await format('docs.md', page, defineConfig());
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
