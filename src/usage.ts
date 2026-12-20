import type { TSESTree } from '@typescript-eslint/types';
import type { Scope } from 'eslint';

import { hasType } from './annotations.ts';
import type { SourceCode } from './define-rule.ts';
import { propertyOf } from './objects.ts';
import { asRole, isFunction, parametersOf, propertyName, ROLES, ROUTE_METHODS } from './roles.ts';
import { findVariable } from './scope.ts';

/** The methods that return the instance. Decorators such as `app.store()` return anything. */
export const RETURNS_INSTANCE = new RegExp(
  `^(?:(?:add|remove|set)[A-Z]\\w*|decorate(?:Request|Reply)?|register|after|route|use|withTypeProvider|${[...ROUTE_METHODS].join('|')})$`,
);

const ONLY_FASTIFY = new Set([
  'addContentTypeParser',
  'decorateReply',
  'decorateRequest',
  'setNotFoundHandler',
  'setSerializerCompiler',
  'setValidatorCompiler',
  'withTypeProvider',
]);

function anyWord(words: Iterable<string | undefined>): RegExp {
  return new RegExp(`\\b(?:${[...words].join('|')})\\b`);
}

/** The words that each sign of `isFastifyCall` needs: keep them in step. */
const SIGNS = [
  [/[Ff]astify/],
  [anyWord(['addHook', ...ONLY_FASTIFY])],
  [/\bregister\b/, /\bprefix\b/],
  [/\broute\b/, /\bmethod\b/, /\burl\b/],
  [anyWord(['setErrorHandler', ...ROUTE_METHODS]), anyWord(['_?rep(?:ly)?', 'schema', ...ROLES])],
];

/** A file without any sign has no instance, and needs no scope analysis, which is slow in Oxlint. */
export function mayUseFastify(text: string, instanceNames: Array<string>): boolean {
  return (
    SIGNS.some((words) => words.every((word) => word.test(text))) ||
    instanceNames.some((name) => text.includes(name))
  );
}

function hasProperty(node: TSESTree.Node | undefined, test: (name: string) => boolean): boolean {
  return (
    node?.type === 'ObjectExpression' &&
    node.properties.some(
      (it) => it.type === 'Property' && it.value.type !== 'Literal' && test(propertyName(it) ?? ''),
    )
  );
}

function hasName(node: TSESTree.Node | undefined, pattern: RegExp): boolean {
  return node?.type === 'Identifier' && pattern.test(node.name);
}

/** Express calls it `res`. */
function isReplyParameter(node: TSESTree.Node | undefined): boolean {
  return !!node && (hasName(node, /^_?rep(?:ly)?$/) || hasType(node, /^FastifyReply/));
}

/** Whether only Fastify declares a route like this. */
function isFastifyRoute(args: Array<TSESTree.CallExpressionArgument>): boolean {
  const [, options] = args;
  const handler = args.at(-1);
  const [request, reply] = isFunction(handler) ? parametersOf(handler) : [];
  if (isReplyParameter(reply)) {
    // Not `redis.get(key, (error, reply) => {})`
    return !hasName(request, /^_?(?:e|er|err\w*|ex)$/);
  }
  if (args.length === 2) {
    return hasProperty(options, (name) => name === 'handler');
  }
  return (
    // Elysia takes its options last, HTTP clients too.
    handler?.type !== 'ObjectExpression' &&
    !hasName(reply, /^_?(?:context|ctx)$/) &&
    hasProperty(options, (name) => name === 'schema' || !!asRole(name))
  );
}

/** Whether only Fastify has a method that takes these arguments. */
export function isFastifyCall({
  callee,
  arguments: args,
}: TSESTree.CallExpression | TSESTree.NewExpression): boolean {
  const method = callee.type === 'MemberExpression' ? propertyName(callee) : undefined;
  const [first, second] = args;
  switch (method) {
    case 'addHook':
      return (
        first?.type === 'Literal' &&
        (first.value === 'onRoute' || first.value === 'onRegister' || !!asRole(first.value))
      );
    case 'register':
      return !!propertyOf(second, 'prefix');
    case 'route':
      return (
        first?.type === 'ObjectExpression' &&
        ['method', 'url', 'handler'].every((name) =>
          first.properties.some((it) =>
            it.type === 'SpreadElement' ? name === 'handler' : propertyName(it) === name,
          ),
        )
      );
    case 'setErrorHandler':
      return isFunction(first) && isReplyParameter(parametersOf(first)[2]);
    default:
      return (
        ONLY_FASTIFY.has(method ?? '') ||
        (ROUTE_METHODS.has(method) && args.length > 1 && isFastifyRoute(args))
      );
  }
}

/** `app.decorateRequest()`, also at the end of `app.register().get()`. */
export function isUsedAsInstance({ identifier }: Scope.Reference): boolean {
  let node = identifier as TSESTree.Node;
  while (node.parent?.type === 'MemberExpression' && node.parent.object === node) {
    const { parent: callee } = node;
    const { parent: call } = callee;
    if (call.type !== 'CallExpression' || call.callee !== callee) {
      return false;
    }
    if (isFastifyCall(call)) {
      return true;
    }
    if (!RETURNS_INSTANCE.test(propertyName(callee) ?? '')) {
      return false;
    }
    node = call;
  }
  return false;
}

/** `app = app.register()` */
export function isOwnChain(
  sourceCode: SourceCode,
  { writeExpr }: Scope.Reference,
  variable: Scope.Variable,
): boolean {
  let node = writeExpr as TSESTree.Node | null | undefined;
  while (node?.type === 'AwaitExpression') {
    node = node.argument;
  }
  let isChain = false;
  while (
    node?.type === 'CallExpression' &&
    node.callee.type === 'MemberExpression' &&
    RETURNS_INSTANCE.test(propertyName(node.callee) ?? '')
  ) {
    node = node.callee.object;
    isChain = true;
  }
  return isChain && node?.type === 'Identifier' && findVariable(sourceCode, node) === variable;
}
