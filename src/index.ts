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
import { requireRouteSchema } from './rules/require-route-schema.ts';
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
  'require-route-schema': requireRouteSchema,
  'route-style': routeStyle,
};

/** Off in `recommended`: these enforce a style. */
const OPT_IN = new Set(['consistent-names', 'require-route-schema', 'route-style']);
/** In no config: `require-route-schema` already reports a route without any schema. */
const ONE_BY_ONE = new Set(['require-body-schema', 'require-response-schema']);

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

const inConfigs = Object.keys(rules).filter((name) => !ONE_BY_ONE.has(name));
const strict = rulesOf(inConfigs);
const recommended = rulesOf(inConfigs.filter((name) => !OPT_IN.has(name)));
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
