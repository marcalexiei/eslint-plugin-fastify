import type { TSESTree } from '@typescript-eslint/types';
import type { Scope } from 'eslint';

import { defineRule } from '../define-rule.ts';
import type { SourceCode } from '../define-rule.ts';
import { isWebsocketRoute, propertyOf } from '../objects.ts';
import { chainsOfParam } from '../reply.ts';
import { isFunction, parametersOf, propertyName } from '../roles.ts';
import { findVariable, functionNamed, isTypeAssertion, unwrap } from '../scope.ts';
import type { Tracker } from '../tracker.ts';

/** Fastify refuses a body schema on GET, HEAD and TRACE, and few DELETE routes read a body. */
const WITH_BODY = new Set(['PATCH', 'POST', 'PUT']);
const WITHOUT_RESPONSE = new Set(['HEAD', 'OPTIONS', 'TRACE']);

/** The HTTP methods of a `route()`, `undefined` when one is computed. */
function methodsOf(options: TSESTree.Node): Array<string> | undefined {
  const value = unwrap(propertyOf(options, 'method')?.value);
  const methods = (value?.type === 'ArrayExpression' ? value.elements : [value]).map((it) =>
    it?.type === 'Literal' ? String(it.value).toUpperCase() : undefined,
  );
  return methods.every((it) => it !== undefined) ? methods : undefined;
}

function hasParams(url: TSESTree.Node | undefined): boolean {
  const value = unwrap(url);
  const texts =
    value?.type === 'TemplateLiteral'
      ? value.quasis.map((it) => it.value.raw)
      : [value?.type === 'Literal' ? String(value.value) : ''];
  // `::` is an escaped colon.
  return texts.some((it) => it.replaceAll('::', '').includes(':'));
}

/** `query` is another name of `querystring`. */
function partName(name: string): string {
  return name === 'query' ? 'querystring' : name;
}

/** `response: {}` has no effect. */
function isEmptyObject(node: TSESTree.Node): boolean {
  const value = unwrap(node);
  return value?.type === 'ObjectExpression' && value.properties.length === 0;
}

/** The parts of a schema, `undefined` when some are built elsewhere. */
function partsOf(schema: TSESTree.ObjectExpression): Set<string> | undefined {
  const names = schema.properties
    .filter((it) => it.type !== 'Property' || !isEmptyObject(it.value))
    .map((it) => (it.type === 'Property' ? propertyName(it) : undefined));
  return names.every((it) => it !== undefined)
    ? new Set(names.map((it) => partName(it)))
    : undefined;
}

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

/** Whether a handler may read the body: only one written inline can be checked. */
function mayUseBody(sourceCode: SourceCode, node: TSESTree.Node | undefined): boolean {
  const handler = unwrap(node) ?? undefined;
  if (!isFunction(handler)) {
    return true;
  }
  const [request] = parametersOf(handler);
  return request?.type === 'Identifier'
    ? chainsOfParam(sourceCode, handler, 0).some(({ start }) => mayReadBody(start))
    : !!request && takesBody(request);
}

/** A use that leaves the object as it is: the options of a route, or a property such as `{ schema }`. */
function isPlainUse(tracker: Tracker, { identifier, init }: Scope.Reference): boolean {
  const { parent } = identifier as TSESTree.Node;
  return (
    !!init ||
    parent?.type === 'Property' ||
    (parent?.type === 'CallExpression' && tracker.routeOptionsOf(parent) === (identifier as never))
  );
}

/** The object literal of an expression, also through a `const` that nothing changes. */
function objectOf(
  sourceCode: SourceCode,
  tracker: Tracker,
  node: TSESTree.Node | null | undefined,
): TSESTree.ObjectExpression | undefined {
  const value = unwrap(node);
  if (value?.type !== 'Identifier') {
    return value?.type === 'ObjectExpression' ? value : undefined;
  }
  const variable = findVariable(sourceCode, value);
  const [def] = variable?.defs ?? [];
  const init =
    def?.type === 'Variable' && def.parent.kind === 'const' && def.node.id.type === 'Identifier'
      ? unwrap(def.node.init as TSESTree.Node | null)
      : undefined;
  return init?.type === 'ObjectExpression' &&
    variable?.references.every((it) => isPlainUse(tracker, it))
    ? init
    : undefined;
}

export const requireRouteSchema = defineRule({
  name: 'require-route-schema',
  description: 'Require a `schema` on every route',
  type: 'suggestion',
  messages: {
    missing: 'Add a `schema` to validate and document this route.',
    incomplete: 'Add {{parts}} to the `schema` of this route.',
  },
  schema: [
    {
      type: 'object',
      properties: { require: { type: 'array', items: { type: 'string' }, uniqueItems: true } },
      additionalProperties: false,
    },
  ],
  create({ options: [option], sourceCode, tracker, report }) {
    const { require: required = [] } = (option ?? {}) as { require?: Array<string> };

    function isNeeded(
      part: string,
      call: TSESTree.CallExpression,
      options: TSESTree.Node,
    ): boolean {
      const method = tracker.methodOf(call);
      if (part === 'params') {
        const url = propertyOf(options, 'url') ?? propertyOf(options, 'path');
        return hasParams(method === 'route' ? url?.value : call.arguments[0]);
      }
      if (part !== 'body' && part !== 'response') {
        return true;
      }
      const methods = method === 'route' ? methodsOf(options) : [String(method).toUpperCase()];
      if (part === 'body') {
        const handler = propertyOf(options, 'handler')?.value ?? call.arguments[2];
        return !!methods?.every((it) => WITH_BODY.has(it)) && mayUseBody(sourceCode, handler);
      }
      return !!methods?.some((it) => !WITHOUT_RESPONSE.has(it)) && !isWebsocketRoute(options);
    }

    return {
      CallExpression(call: TSESTree.CallExpression): void {
        const given = tracker.routeOptionsOf(call);
        if (!given) {
          return;
        }
        const options = objectOf(sourceCode, tracker, given);
        const schema = propertyOf(options, 'schema');
        // Options built elsewhere may have a schema.
        const hasNoSchema = options?.properties.every(({ type }) => type === 'Property') && !schema;
        if (isFunction(given) || functionNamed(sourceCode, given) || hasNoSchema) {
          report({
            node: (call.callee as TSESTree.MemberExpression).property,
            messageId: 'missing',
          });
          return;
        }
        if (!options || !schema || required.length === 0) {
          return;
        }
        // Options spread below the schema may replace it.
        const isLast = options.properties
          .slice(options.properties.indexOf(schema))
          .every(({ type }) => type === 'Property');
        const value = isLast ? objectOf(sourceCode, tracker, schema.value) : undefined;
        const parts = value && partsOf(value);
        const missing =
          parts && required.filter((it) => !parts.has(partName(it)) && isNeeded(it, call, options));
        if (missing && missing.length > 0) {
          report({
            node: schema.key,
            messageId: 'incomplete',
            data: { parts: missing.map((it) => `\`${it}\``).join(', ') },
          });
        }
      },
    };
  },
});
