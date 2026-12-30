import { defineRule } from '../define-rule.ts';
import { isReply, isSetter, replyChains } from '../reply.ts';
import type { Chain } from '../reply.ts';
import type { FunctionNode } from '../roles.ts';
import { isDirectlyIn } from '../scope.ts';

/** `const r = reply.code(200)` and `fail(reply.code(400))` may send later. */
function isPassedOn(chain: Chain): boolean {
  const type = chain.end.parent?.type;
  return isReply(chain) && (type === 'VariableDeclarator' || type === 'CallExpression');
}

export const noUnsentReply = defineRule({
  name: 'no-unsent-reply',
  description: 'Disallow returning or awaiting an unsent `reply`',
  heuristics: true,
  messages: { hangs: 'This reply is never sent, so the request hangs: call `.send()`.' },
  create: ({ sourceCode, tracker, report }) => ({
    ':function': (fn: FunctionNode): void => {
      const chains = replyChains(sourceCode, fn, tracker.roleOf(fn));
      const isWait = ({ end: { parent } }: Chain): boolean =>
        parent?.type === 'ReturnStatement' || parent?.type === 'AwaitExpression' || parent === fn;

      for (const chain of chains) {
        const { end } = chain;
        if (!isWait(chain) || !isReply(chain) || !isDirectlyIn(sourceCode, end, fn)) {
          continue;
        }
        const mayBeSent = chains.some(
          (it) =>
            it !== chain &&
            (!isSetter(it) || isPassedOn(it)) &&
            // `return reply.send()` in another branch did not run.
            !(it.end.parent?.type === 'ReturnStatement' && isDirectlyIn(sourceCode, it.end, fn)) &&
            !(it.names.length === 0 && isWait(it)) &&
            (it.start.range[0] < end.range[0] || !isDirectlyIn(sourceCode, it.start, fn)),
        );
        if (!mayBeSent) {
          report({ node: end, messageId: 'hangs' });
        }
      }
    },
  }),
});
