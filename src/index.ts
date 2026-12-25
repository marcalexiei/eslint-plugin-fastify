import { noMixAsyncCallback } from './rules/no-mix-async-callback.ts';
import { noUnsentReply } from './rules/no-unsent-reply.ts';
import { requireHookCompletion } from './rules/require-hook-completion.ts';
import { requireReturnReply } from './rules/require-return-reply.ts';
import { requireRouteSchema } from './rules/require-route-schema.ts';
import type { RuleModule } from './types.ts';

const rules = {
  'no-mix-async-callback': noMixAsyncCallback,
  'no-unsent-reply': noUnsentReply,
  'require-hook-completion': requireHookCompletion,
  'require-return-reply': requireReturnReply,
  'require-route-schema': requireRouteSchema,
};

const plugin: { meta: { name: string }; rules: Record<keyof typeof rules, RuleModule> } = {
  meta: { name: 'eslint-plugin-fastify' },
  rules,
};

export default plugin;
