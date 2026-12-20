import type { TSESTree } from '@typescript-eslint/types';

export type FunctionNode =
  | TSESTree.ArrowFunctionExpression
  | TSESTree.FunctionDeclaration
  | TSESTree.FunctionExpression;

/** What Fastify uses a function for, and the parameters it passes. */
const PARAMETERS = {
  plugin: ['instance', 'options', 'done'],
  handler: ['request', 'reply'],
  wsHandler: ['socket', 'request'],
  errorHandler: ['error', 'request', 'reply'],
  onRequest: ['request', 'reply', 'done'],
  preParsing: ['request', 'reply', 'payload', 'done'],
  preValidation: ['request', 'reply', 'done'],
  preHandler: ['request', 'reply', 'done'],
  preSerialization: ['request', 'reply', 'payload', 'done'],
  onSend: ['request', 'reply', 'payload', 'done'],
  onResponse: ['request', 'reply', 'done'],
  onError: ['request', 'reply', 'error', 'done'],
  onTimeout: ['request', 'reply', 'done'],
  onRequestAbort: ['request', 'done'],
  onReady: ['done'],
  onListen: ['done'],
  preClose: ['done'],
  onClose: ['instance', 'done'],
} as const;

export type Role = keyof typeof PARAMETERS;
export type Parameter = (typeof PARAMETERS)[Role][number];

export const ROLES = Object.keys(PARAMETERS);

/** The position of a parameter, or -1. */
export function parameterIndex(role: Role | undefined, name: Parameter): number {
  return role ? (PARAMETERS[role] as ReadonlyArray<Parameter>).indexOf(name) : -1;
}

/** The names of the parameters Fastify passes, in order. */
export function parameterNames(role: Role | undefined): ReadonlyArray<Parameter> {
  return role ? PARAMETERS[role] : [];
}

/** The parameters Fastify passes, so without TypeScript's `this`. */
export function parametersOf(fn: FunctionNode): Array<TSESTree.Parameter> {
  const [first] = fn.params;
  return first?.type === 'Identifier' && first.name === 'this' ? fn.params.slice(1) : fn.params;
}

export function isFunction(node: TSESTree.Node | undefined): node is FunctionNode {
  return !!node?.type.includes('Function');
}

/** `fastify.get()` and friends: `(url, options?, handler)`. */
export const ROUTE_METHODS: ReadonlySet<string | undefined> = new Set([
  'all',
  'delete',
  'get',
  'head',
  'options',
  'patch',
  'post',
  'put',
  'query',
  'trace',
]);

/** The role a hook or route option name gives to its function. */
export function asRole(name: unknown): Role | undefined {
  return typeof name === 'string' && name !== 'plugin' && Object.hasOwn(PARAMETERS, name)
    ? (name as Role)
    : undefined;
}

export function propertyName(
  node: TSESTree.MemberExpression | TSESTree.Property,
): string | undefined {
  const key = node.type === 'Property' ? node.key : node.property;
  if (key.type === 'Identifier' && !node.computed) {
    return key.name;
  }
  return key.type === 'Literal' ? String(key.value) : undefined;
}
