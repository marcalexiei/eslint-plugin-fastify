import type { TSESTree } from '@typescript-eslint/types';

import type { SourceCode } from './define-rule.ts';
import { parameterIndex, parametersOf, propertyName } from './roles.ts';
import type { FunctionNode, Parameter, Role } from './roles.ts';

const SENDING_ROLES = new Set<Role | undefined>([
  'handler',
  'errorHandler',
  'onRequest',
  'preParsing',
  'preValidation',
  'preHandler',
]);

/** Fastify's own, then `@fastify/static`, `@fastify/view`, `@fastify/reply-from` and `@fastify/sensible`. */
const SENDERS = new Set(
  `send redirect callNotFound
  sendFile download
  view
  from
  badRequest unauthorized paymentRequired forbidden notFound methodNotAllowed notAcceptable
  proxyAuthenticationRequired requestTimeout conflict gone lengthRequired preconditionFailed
  payloadTooLarge uriTooLong unsupportedMediaType rangeNotSatisfiable expectationFailed imateapot
  misdirectedRequest unprocessableEntity locked failedDependency tooEarly upgradeRequired
  preconditionRequired tooManyRequests requestHeaderFieldsTooLarge unavailableForLegalReasons
  internalServerError notImplemented badGateway serviceUnavailable gatewayTimeout
  httpVersionNotSupported variantAlsoNegotiates insufficientStorage loopDetected
  bandwidthLimitExceeded notExtended networkAuthenticationRequired getHttpError`.split(/\s+/),
);

/** These return `reply`: Fastify's own, then `@fastify/cookie` and `@fastify/sensible`. */
const CHAINABLE = `code status header headers removeHeader type serializer trailer
  setCookie cookie clearCookie
  cacheControl preventCache revalidate staticCache stale maxAge`.split(/\s+/);

const SETTERS = new Set([
  ...CHAINABLE,
  'vary',
  'statusCode',
  'getHeader',
  'getHeaders',
  'hasHeader',
]);

/** A use of `reply`: `reply.code(200).send(x)` has the names `code` and `send`. */
export interface Chain {
  names: Array<string>;
  start: TSESTree.Node;
  /** The outermost node of the chain. */
  end: TSESTree.Node;
}

function chainOf(start: TSESTree.Node): Chain {
  const names: Array<string> = [];
  let end = start;
  for (let { parent } = end; parent; { parent } = end) {
    if (parent.type === 'MemberExpression' && parent.object === end) {
      names.push(propertyName(parent) ?? '');
    } else if (parent.type !== 'CallExpression' || parent.callee !== end) {
      break;
    }
    end = parent;
  }
  return { names, start, end };
}

export function chainsOfParam(
  sourceCode: SourceCode,
  fn: FunctionNode,
  index: number,
): Array<Chain> {
  const param = parametersOf(fn)[index];
  return sourceCode
    .getDeclaredVariables(fn)
    .filter((variable) => variable.identifiers[0] === (param as never))
    .flatMap((variable) => variable.references)
    .map((reference) => chainOf(reference.identifier as TSESTree.Node));
}

/** The uses of a parameter that Fastify passes to a function with this role. */
export function chainsOf(
  sourceCode: SourceCode,
  fn: FunctionNode,
  role: Role | undefined,
  name: Parameter,
): Array<Chain> {
  const index = parameterIndex(role, name);
  return index === -1 ? [] : chainsOfParam(sourceCode, fn, index);
}

export function maySend(role: Role | undefined): boolean {
  return SENDING_ROLES.has(role);
}

/** The uses of `reply` in the functions that may send it. */
export function replyChains(
  sourceCode: SourceCode,
  fn: FunctionNode,
  role: Role | undefined,
): Array<Chain> {
  return maySend(role) ? chainsOf(sourceCode, fn, role, 'reply') : [];
}

/** `reply.code(200).send()`, but not `reply.sse.send()`, which is not Fastify's. */
export function isSend({ names }: Chain): boolean {
  const index = names.findIndex((name) => SENDERS.has(name));
  return index !== -1 && names.slice(0, index).every((name) => CHAINABLE.includes(name));
}

/** Only sets the status or headers, so it cannot send. Unknown methods might. */
export function isSetter({ names }: Chain): boolean {
  return names.length > 0 && names.every((name) => SETTERS.has(name));
}

/** `reply` itself, or a chain of calls that return it. */
export function isReply({ names, end }: Chain): boolean {
  return (
    names.every((name) => CHAINABLE.includes(name)) &&
    (names.length === 0 || end.type === 'CallExpression')
  );
}
