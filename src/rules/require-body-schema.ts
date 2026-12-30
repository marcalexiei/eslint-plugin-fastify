import type { TSESTree } from '@typescript-eslint/types';

import { defineRule } from '../define-rule.ts';
import type { SourceCode } from '../define-rule.ts';
import { propertyOf } from '../objects.ts';
import { chainsOfParam } from '../reply.ts';
import { isFunction, parametersOf, propertyName } from '../roles.ts';
import { routeSchemaOf } from '../route-schema.ts';
import { functionNamed, isTypeAssertion, unwrap } from '../scope.ts';

/** Fastify refuses a body schema on GET, HEAD and TRACE, and few DELETE routes read a body. */
const WITH_BODY = new Set(['PATCH', 'POST', 'PUT']);

/** A computed name may be any. */
function isBody(name: string | undefined): boolean {
  return name === undefined || /body/i.test(name);
}

function takesBody(pattern: TSESTree.Node): boolean {
  return (
    pattern.type !== 'ObjectPattern' ||
    pattern.properties.some((it) => it.type !== 'Property' || isBody(propertyName(it)))
  );
}

/** Whether a use of `request` may read the body: `request.body`, or `request` passed on. */
function mayReadBody(request: TSESTree.Node): boolean {
  const { parent } = request;
  if (parent && isTypeAssertion(parent)) {
    return mayReadBody(parent);
  }
  if (parent?.type === 'MemberExpression' && parent.object === request) {
    return isBody(propertyName(parent));
  }
  return parent?.type !== 'VariableDeclarator' || takesBody(parent.id);
}

/** Whether a handler may read the body: only one in this file can be checked. */
function mayUseBody(sourceCode: SourceCode, node: TSESTree.Node | undefined): boolean {
  const value = unwrap(node) ?? undefined;
  const handler = isFunction(value) ? value : value && functionNamed(sourceCode, value);
  if (!handler) {
    return true;
  }
  const [request] = parametersOf(handler);
  return request?.type === 'Identifier'
    ? chainsOfParam(sourceCode, handler, 0).some(({ start }) => mayReadBody(start))
    : !!request && takesBody(request);
}

export const requireBodySchema = defineRule({
  name: 'require-body-schema',
  description: 'Require a `body` schema on routes that read a body',
  heuristics: true,
  type: 'suggestion',
  messages: { missing: 'Add a `body` schema, or Fastify accepts any body here.' },
  create: ({ report, ...context }) => ({
    CallExpression(call: TSESTree.CallExpression): void {
      const route = routeSchemaOf(context, call);
      if (!route?.methods?.every((it) => WITH_BODY.has(it)) || route.parts.includes('body')) {
        return;
      }
      const handler = propertyOf(route.options, 'handler')?.value ?? call.arguments.at(-1);
      if (mayUseBody(context.sourceCode, handler)) {
        report({ node: route.node, messageId: 'missing' });
      }
    },
  }),
});
