import type { TSESTree } from '@typescript-eslint/types';

import { defineRule } from '../define-rule.ts';
import { isWebsocketRoute } from '../objects.ts';
import { routeSchemaOf } from '../route-schema.ts';

const WITHOUT_RESPONSE = new Set(['HEAD', 'OPTIONS', 'TRACE']);

export const requireResponseSchema = defineRule({
  name: 'require-response-schema',
  description: 'Require a `response` schema on every route',
  heuristics: true,
  type: 'suggestion',
  messages: { missing: 'Add a `response` schema, or every property of the response is sent.' },
  create: ({ report, ...context }) => ({
    CallExpression(call: TSESTree.CallExpression): void {
      const route = routeSchemaOf(context, call);
      if (
        route?.methods?.some((it) => !WITHOUT_RESPONSE.has(it)) &&
        !route.parts.includes('response') &&
        !isWebsocketRoute(route.options)
      ) {
        report({ node: route.node, messageId: 'missing' });
      }
    },
  }),
});
