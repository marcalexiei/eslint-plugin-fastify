import type { TSESTree } from '@typescript-eslint/types';

import { defineRule } from '../define-rule.ts';
import { parameterIndex, parametersOf } from '../roles.ts';
import type { FunctionNode } from '../roles.ts';

/** `export default async (fastify, id, full)` may be a helper: only the name tells it from a plugin. */
function isCallback(node: TSESTree.Parameter): boolean {
  return node.type === 'Identifier' && /^_?(?:done|next|cb|callback)$/i.test(node.name);
}

export const noMixAsyncCallback = defineRule({
  name: 'no-mix-async-callback',
  description: 'Disallow `done` in async hooks and plugins',
  heuristics: true,
  messages: { mixed: 'Async {{role}} must not take `done`: return or throw instead.' },
  create: ({ tracker, report }) => ({
    ':function[async=true]': (fn: FunctionNode): void => {
      const role = tracker.roleOf(fn);
      const done = parametersOf(fn)[parameterIndex(role, 'done')];
      if (!done || done.type === 'RestElement') {
        return;
      }
      if (role === 'plugin' && tracker.isDefaultExport(fn) && !isCallback(done)) {
        return;
      }
      report({
        node: done,
        messageId: 'mixed',
        data: { role: role === 'plugin' ? role : `\`${role}\` hook` },
      });
    },
  }),
});
