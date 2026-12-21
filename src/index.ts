import { requireReturnReply } from './rules/require-return-reply.ts';
import type { RuleModule } from './types.ts';

const rules = {
  'require-return-reply': requireReturnReply,
};

const plugin: { meta: { name: string }; rules: Record<keyof typeof rules, RuleModule> } = {
  meta: { name: 'eslint-plugin-fastify' },
  rules,
};

export default plugin;
