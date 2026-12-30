import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';

import { defineRule } from '../define-rule.ts';
import type { SourceCode } from '../define-rule.ts';
import { isSend, replyChains } from '../reply.ts';
import type { Chain } from '../reply.ts';
import { parametersOf } from '../roles.ts';
import type { FunctionNode } from '../roles.ts';
import { findVariable, isDirectlyIn } from '../scope.ts';
import { contains, statementOf, statementsAfter, statementsBelow } from '../statements.ts';
import type { Tracker } from '../tracker.ts';

function statementAround(node: TSESTree.Node): TSESTree.Node {
  let statement = node;
  while (statement.parent && !/(?:Statement|Declaration)$/.test(statement.type)) {
    statement = statement.parent;
  }
  return statement;
}

/** `later` is a statement after `node`, in one of the blocks around it. */
function follows(later: TSESTree.Node, node: TSESTree.Node): boolean {
  const block = later.parent;
  return !!block && later.range[0] > node.range[1] && block.range[0] <= node.range[0];
}

/** `decorate('authenticate', async (request, reply) => {})` is a hook, used as `fastify.authenticate`. */
function isDecoratedHook(tracker: Tracker, fn: FunctionNode): boolean {
  const [, reply] = parametersOf(fn);
  return (
    reply?.type === 'Identifier' &&
    /^(?:reply|response|res|rep)$/.test(reply.name) &&
    tracker.isDecorator(fn)
  );
}

/** Whether something between `node` and the function around it passes `test`. */
function isInside(
  node: TSESTree.Node,
  fn: FunctionNode,
  test: (ancestor: TSESTree.Node) => boolean,
): boolean {
  for (let { parent } = node; parent && parent !== fn; { parent } = parent) {
    if (test(parent)) {
      return true;
    }
  }
  return false;
}

/** `reply.send(stream); stream.push(null)`: awaiting the reply would wait for the stream forever. */
function isUsedLater(sourceCode: SourceCode, { end }: Chain): boolean {
  const [body] = end.type === 'CallExpression' ? end.arguments : [];
  return (
    body?.type === 'Identifier' &&
    !!findVariable(sourceCode, body)?.references.some(
      ({ identifier }) => (identifier as TSESTree.Node).range[0] > end.range[1],
    )
  );
}

/** `function send() {}` may come after the `return reply` that waits for it. */
function isDeclaration({ type }: TSESTree.Node): boolean {
  return type === 'FunctionDeclaration';
}

/** A hook cannot wait for its own deadline. */
function isTimer(node: TSESTree.Node): boolean {
  return (
    node.type === 'CallExpression' &&
    node.callee.type === 'Identifier' &&
    node.callee.name === 'setTimeout'
  );
}

function isLoop({ type }: TSESTree.Node): boolean {
  return /^(?:For|While|DoWhile)/.test(type);
}

export const requireReturnReply = defineRule({
  name: 'require-return-reply',
  description: 'Require async handlers and hooks to return or await the reply they send',
  heuristics: true,
  hasSuggestions: true,
  messages: {
    missing: 'Return or await this reply, or Fastify may carry on before it is sent.',
    addAwait: 'Await the reply.',
    addReturn: 'Return the reply.',
  },
  create: ({ sourceCode, tracker, report }) => ({
    ':function[async=true]': (fn: FunctionNode): void => {
      const role =
        tracker.roleOf(fn) ?? (isDecoratedHook(tracker, fn) ? ('preHandler' as const) : undefined);
      const isHook = role !== 'handler' && role !== 'errorHandler';
      const chains = replyChains(sourceCode, fn, role);
      const waits = chains
        .filter(({ end }) => /^(?:ReturnStatement|AwaitExpression)$/.test(end.parent?.type ?? ''))
        .map((chain) => ({ statement: statementAround(chain.end), sends: isSend(chain) }));

      for (const chain of chains) {
        const { end, names } = chain;
        const statement = statementOf(end);
        if (!statement || !isSend(chain) || names.includes('then')) {
          continue;
        }
        const isDirect = isDirectlyIn(sourceCode, end, fn);
        const exit = isDirect
          ? statementsBelow(statement).find(({ type }) => type === 'ReturnStatement')
          : undefined;
        const isAwaited =
          waits.length > 0 &&
          (isInside(end, fn, isDeclaration) ||
            waits.some(
              // A later `return reply.send()` does not wait for this one: it sends twice.
              ({ statement: it, sends }) =>
                !(isDirect && sends) && follows(it, end) && (!exit || it.range[0] <= exit.range[0]),
            ));
        if (isAwaited || (isHook && isInside(end, fn, isTimer))) {
          continue;
        }
        const isSending = (it: TSESTree.Node): boolean =>
          chains.some(
            (other) =>
              isSend(other) && contains(it, other.end) && isDirectlyIn(sourceCode, other.end, fn),
          );
        const after = statementsAfter(statement);
        const sendsAgain = after.some((it) => isSending(it));
        const sendsAfterLoop =
          !exit &&
          isInside(
            end,
            fn,
            (it) => isLoop(it) && statementsAfter(it).some((next) => isSending(next)),
          );
        const isGuard =
          statementsBelow(statement).length === 0 &&
          (sendsAgain || after.some((it) => it.type === 'ReturnStatement' && it.argument));
        const canAwait = !sendsAgain && !sendsAfterLoop && !isUsedLater(sourceCode, chain);
        const keyword = isGuard ? 'return' : 'await';
        report({
          node: end,
          messageId: 'missing',
          suggest:
            isDirect && (isGuard || canAwait)
              ? [
                  {
                    messageId: isGuard ? 'addReturn' : 'addAwait',
                    fix: (fixer): Rule.Fix =>
                      fixer.replaceText(
                        statement,
                        sourceCode
                          .getText(statement)
                          .replace(/^(?<open>[\s(]*)(?:void\b\s*)?/, `${keyword} $<open>`),
                      ),
                  },
                ]
              : [],
        });
      }
    },
  }),
});
