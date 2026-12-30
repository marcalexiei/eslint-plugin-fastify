import type { TSESTree } from '@typescript-eslint/types';

import { defineRule } from '../define-rule.ts';
import { routeSchemaOf } from '../route-schema.ts';

export const requireRouteSchema = defineRule({
  name: 'require-route-schema',
  description: 'Require a `schema` on every route',
  type: 'suggestion',
  messages: { missing: 'Add a `schema` to validate and document this route.' },
  create: ({ report, ...context }) => ({
    CallExpression(call: TSESTree.CallExpression): void {
      const route = routeSchemaOf(context, call);
      if (route && !route.parts) {
        report({ node: route.node, messageId: 'missing' });
      }
    },
  }),
});
