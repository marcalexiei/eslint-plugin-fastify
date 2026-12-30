import type { TSESTree } from '@typescript-eslint/types';
import type { Scope } from 'eslint';

import type { SourceCode } from './define-rule.ts';
import { propertyOf } from './objects.ts';
import { isFunction, propertyName } from './roles.ts';
import { findVariable, functionNamed, unwrap } from './scope.ts';
import type { Tracker } from './tracker.ts';

/** The HTTP methods of a `route()`, `undefined` when one is computed. */
function methodsOf(options: TSESTree.Node): Array<string> | undefined {
  const value = unwrap(propertyOf(options, 'method')?.value);
  const methods = (value?.type === 'ArrayExpression' ? value.elements : [value]).map((it) =>
    it?.type === 'Literal' ? String(it.value).toUpperCase() : undefined,
  );
  return methods.every((it) => it !== undefined) ? methods : undefined;
}

function isUndefined(node: TSESTree.Node): boolean {
  const value = unwrap(node);
  return value?.type === 'Identifier' && value.name === 'undefined';
}

/** `response: {}` has no effect. */
function isEmpty(node: TSESTree.Node): boolean {
  const value = unwrap(node);
  return isUndefined(node) || (value?.type === 'ObjectExpression' && value.properties.length === 0);
}

/** The parts of a schema, `undefined` when some are built elsewhere. */
function partsOf(schema: TSESTree.ObjectExpression): Array<string> | undefined {
  const names = schema.properties
    .filter((it) => it.type !== 'Property' || !isEmpty(it.value))
    .map((it) => (it.type === 'Property' ? propertyName(it) : undefined));
  return names.every((it) => it !== undefined) ? names : undefined;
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

export interface RouteSchema {
  /** Where to report: the `schema` key, or the method when there is none. */
  node: TSESTree.Node;
  options: TSESTree.ObjectExpression | undefined;
  /** `undefined` when they cannot be told. */
  methods: Array<string> | undefined;
  /** Empty when the route has no schema. */
  parts: Array<string>;
}

/** The schema of a route, `undefined` when it cannot be told. */
export function routeSchemaOf(
  { sourceCode, tracker }: { sourceCode: SourceCode; tracker: Tracker },
  call: TSESTree.CallExpression,
): RouteSchema | undefined {
  const given = tracker.routeOptionsOf(call);
  if (!given) {
    return undefined;
  }
  const options = objectOf(sourceCode, tracker, given);
  const method = tracker.methodOf(call);
  const methods =
    method === 'route' ? options && methodsOf(options) : [String(method).toUpperCase()];

  const property = propertyOf(options, 'schema');
  // Options built elsewhere may have a schema.
  const hasNoSchema = options?.properties.every(({ type }) => type === 'Property') && !property;
  if (isFunction(given) || functionNamed(sourceCode, given) || hasNoSchema) {
    const node = (call.callee as TSESTree.MemberExpression).property;
    return { node, options, methods, parts: [] };
  }
  // Options spread below the schema may replace it.
  const isLast =
    property &&
    options?.properties
      .slice(options.properties.indexOf(property))
      .every(({ type }) => type === 'Property');
  if (!isLast) {
    return undefined;
  }
  const schema = objectOf(sourceCode, tracker, property.value);
  const parts = isUndefined(property.value) ? [] : schema && partsOf(schema);
  return parts ? { node: property.key, options, methods, parts } : undefined;
}
