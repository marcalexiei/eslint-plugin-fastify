import { consistentNames } from './rules/consistent-names.ts';
import { noEmptyResponseSchema } from './rules/no-empty-response-schema.ts';
import { noMixAsyncCallback } from './rules/no-mix-async-callback.ts';
import { noRequestUrlGuard } from './rules/no-request-url-guard.ts';
import { noUnsentReply } from './rules/no-unsent-reply.ts';
import { noUppercaseHeader } from './rules/no-uppercase-header.ts';
import { requireBodySchema } from './rules/require-body-schema.ts';
import { requireHookCompletion } from './rules/require-hook-completion.ts';
import { requireResponseSchema } from './rules/require-response-schema.ts';
import { requireReturnReply } from './rules/require-return-reply.ts';
import { routeStyle } from './rules/route-style.ts';
import type { EslintConfig, OxlintConfig, RuleModule } from './types.ts';

const rules = {
  'consistent-names': consistentNames,
  'no-empty-response-schema': noEmptyResponseSchema,
  'no-mix-async-callback': noMixAsyncCallback,
  'no-request-url-guard': noRequestUrlGuard,
  'no-unsent-reply': noUnsentReply,
  'no-uppercase-header': noUppercaseHeader,
  'require-body-schema': requireBodySchema,
  'require-hook-completion': requireHookCompletion,
  'require-response-schema': requireResponseSchema,
  'require-return-reply': requireReturnReply,
  'route-style': routeStyle,
};

/** Off in `recommended`: these ask for schemas, or enforce a style. */
const OPT_IN = new Set([
  'consistent-names',
  'require-body-schema',
  'require-response-schema',
  'route-style',
]);

interface Plugin {
  meta: { name: string };
  rules: Record<keyof typeof rules, RuleModule>;
  configs: {
    recommended: EslintConfig<Plugin>;
    strict: EslintConfig<Plugin>;
    oxlintRecommended: OxlintConfig;
    oxlintStrict: OxlintConfig;
  };
}

const plugin = { meta: { name: 'eslint-plugin-fastify' }, rules } as Plugin;

function rulesOf(names: Array<string>): OxlintConfig['rules'] {
  return Object.fromEntries(names.map((name) => [`fastify/${name}`, 'error']));
}

const strict = rulesOf(Object.keys(rules));
const recommended = rulesOf(Object.keys(rules).filter((name) => !OPT_IN.has(name)));
const plugins = { fastify: plugin };
const jsPlugins = [plugin.meta.name];

plugin.configs = {
  recommended: { name: 'fastify/recommended', plugins, rules: recommended },
  strict: { name: 'fastify/strict', plugins, rules: strict },
  // Without `plugins`, extending these would enable the default plugins of Oxlint.
  oxlintRecommended: { plugins: [], jsPlugins, rules: recommended },
  oxlintStrict: { plugins: [], jsPlugins, rules: strict },
};

export default plugin;
