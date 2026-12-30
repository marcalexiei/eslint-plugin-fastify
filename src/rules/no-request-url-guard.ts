import type { TSESTree } from '@typescript-eslint/types';

import { defineRule } from '../define-rule.ts';
import type { SourceCode } from '../define-rule.ts';
import { isSend, replyChains } from '../reply.ts';
import { isFunction, parameterIndex, parametersOf, propertyName } from '../roles.ts';
import type { FunctionNode, Role } from '../roles.ts';
import { findVariable, isTypeAssertion } from '../scope.ts';
import { contains, isExit, statementsAfter } from '../statements.ts';

const HOOKS = new Set<Role | undefined>(['onRequest', 'preParsing', 'preValidation', 'preHandler']);

/** Answers 401 or 403, or calls the usual decorators that do. */
const DENIES =
  /\b(?:code|status)\(\s*40[13]\b|\b(?:unauthorized|forbidden|jwtVerify|authenticate|basicAuth|verifyBearerAuth)\(|\bthrow\b[^;]*(?:\b40[13]\b|unauthori[sz]ed|forbidden)/i;

/** The URL a client sends: all of it, or without the query string. */
type Url = 'whole' | 'path' | undefined;
/** What a condition gives, `undefined` when it depends on something else. */
type Answer = boolean | undefined;
/** The two ways around a check: a URL that is written otherwise, and one with more in its query string. */
type Trick = 'encoded' | 'query';

function unwrapChain(node: TSESTree.Node): TSESTree.Node {
  return isTypeAssertion(node) || node.type === 'ChainExpression'
    ? unwrapChain(node.expression)
    : node;
}

function isQuestionMark(node: TSESTree.Node | undefined): boolean {
  return node?.type === 'Literal' && node.value === '?';
}

/** Reads what a condition gives for a URL that uses a trick. */
function createReader(
  sourceCode: SourceCode,
  fn: FunctionNode,
  role: Role | undefined,
): (node: TSESTree.Node, trick: Trick) => Answer {
  const request = parametersOf(fn)[parameterIndex(role, 'request')];

  /** The value of a variable that is written once. */
  function valueOf(node: TSESTree.Identifier): TSESTree.Node | undefined {
    const { defs = [], references = [] } = findVariable(sourceCode, node) ?? {};
    const [def] = defs;
    const init = def?.type === 'Variable' ? (def.node.init as TSESTree.Node | null) : undefined;
    const isStable =
      def?.name === (def?.node as { id?: unknown } | undefined)?.id &&
      references.filter((it) => it.isWrite()).length === 1;
    // `var a = b; var b = a` must not loop.
    return init && isStable && init.range[1] <= node.range[0] ? init : undefined;
  }

  function isRequest(node: TSESTree.Node): boolean {
    return (
      !!request &&
      node.type === 'Identifier' &&
      findVariable(sourceCode, node)?.identifiers[0] === (request as never)
    );
  }

  function urlOf(wrapped: TSESTree.Node): Url {
    const node = unwrapChain(wrapped);
    if (node.type === 'Identifier') {
      const value = valueOf(node);
      return value && urlOf(value);
    }
    // `request.url ?? ''`
    if (node.type === 'LogicalExpression') {
      return urlOf(node.left);
    }
    if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression') {
      return propertyName(node.callee) === 'toLowerCase' ? urlOf(node.callee.object) : undefined;
    }
    if (node.type !== 'MemberExpression') {
      return undefined;
    }
    const object = unwrapChain(node.object);
    const name = propertyName(node);
    if (name === 'url' || name === 'originalUrl') {
      const owner =
        object.type === 'MemberExpression' && propertyName(object) === 'raw'
          ? object.object
          : object;
      return isRequest(owner) ? 'whole' : undefined;
    }
    // `new URL(request.url, base).pathname`
    if (name === 'pathname' && object.type === 'NewExpression') {
      const [url] = object.arguments;
      return url && urlOf(url) && 'path';
    }
    // `request.url.split('?')[0]`
    if (name !== '0' || object.type !== 'CallExpression') {
      return undefined;
    }
    const { callee } = object;
    const isSplit =
      callee.type === 'MemberExpression' &&
      propertyName(callee) === 'split' &&
      isQuestionMark(object.arguments[0]);
    return isSplit && urlOf(callee.object) ? 'path' : undefined;
  }

  function answerOfCall(
    { callee, arguments: [first] }: TSESTree.CallExpression,
    trick: Trick,
  ): Answer {
    if (callee.type !== 'MemberExpression' || !first) {
      return undefined;
    }
    const name = propertyName(callee) ?? '';
    // `PREFIXES.some((prefix) => request.url.startsWith(prefix))`
    if (name === 'some' && first.type === 'ArrowFunctionExpression') {
      return answerOf(first.body, trick);
    }
    const url = /^(?:startsWith|endsWith|includes)$/.test(name) ? urlOf(callee.object) : undefined;
    if (trick === 'query') {
      const isLoose = url === 'whole' && name !== 'startsWith' && !isQuestionMark(first);
      return isLoose || undefined;
    }
    // `PATHS.has(request.url)` and `/^\/admin/.test(request.url)`
    return url || (/^(?:has|includes|test)$/.test(name) && urlOf(first)) ? false : undefined;
  }

  function answerOf(wrapped: TSESTree.Node, trick: Trick): Answer {
    const node = unwrapChain(wrapped);
    if (node.type === 'Identifier') {
      const value = valueOf(node);
      return value && answerOf(value, trick);
    }
    if (node.type === 'CallExpression') {
      return answerOfCall(node, trick);
    }
    if (node.type === 'UnaryExpression' && node.operator === '!') {
      const answer = answerOf(node.argument, trick);
      return answer === undefined ? undefined : !answer;
    }
    if (node.type === 'LogicalExpression' && node.operator !== '??') {
      const left = answerOf(node.left, trick);
      const right = answerOf(node.right, trick);
      // One `true` decides `||`, one `false` decides `&&`.
      const decisive = node.operator === '||';
      if (left === decisive || right === decisive) {
        return decisive;
      }
      return left === right ? left : undefined;
    }
    const isComparison =
      trick === 'encoded' && node.type === 'BinaryExpression' && /^[!=]==?$/.test(node.operator);
    return isComparison && (urlOf(node.left) ?? urlOf(node.right))
      ? node.operator.startsWith('!')
      : undefined;
  }

  return answerOf;
}

function functionAround(node: TSESTree.Node): FunctionNode | undefined {
  let { parent } = node;
  while (parent && !isFunction(parent)) {
    ({ parent } = parent);
  }
  return parent;
}

export const noRequestUrlGuard = defineRule({
  name: 'no-request-url-guard',
  description: 'Disallow access checks based on `request.url`',
  heuristics: true,
  messages: {
    encoded:
      'An encoded URL, such as `/%61dmin`, skips this check: use `request.routeOptions.url`.',
    query: 'A query string, such as `?/public`, skips this check: use `request.routeOptions.url`.',
  },
  create: ({ sourceCode, tracker, report }) => ({
    IfStatement(statement: TSESTree.IfStatement): void {
      const { test, consequent, alternate } = statement;
      const fn = functionAround(statement);
      const role = fn && tracker.roleOf(fn);
      if (!fn || !HOOKS.has(role)) {
        return;
      }
      const answerOf = createReader(sourceCode, fn, role);
      const others = [...(alternate ? [alternate] : []), ...statementsAfter(statement)];
      const denies = (node: TSESTree.Node): boolean => DENIES.test(sourceCode.getText(node));
      const sends = (node: TSESTree.Node): boolean =>
        replyChains(sourceCode, fn, role).some((it) => isSend(it) && contains(node, it.end));
      const last = consequent.type === 'BlockStatement' ? consequent.body.at(-1) : consequent;
      const isSkip =
        !!last &&
        isExit(last) &&
        !denies(consequent) &&
        !sends(consequent) &&
        others.some((it) => denies(it));
      // With another answer in the other case, this only chooses between them.
      const isCheck = denies(consequent) && !others.some((it) => denies(it) || sends(it));

      if ((isSkip || isCheck) && answerOf(test, 'encoded') === isSkip) {
        report({ node: test, messageId: 'encoded' });
      } else if (isSkip && answerOf(test, 'query')) {
        report({ node: test, messageId: 'query' });
      }
    },
  }),
});
