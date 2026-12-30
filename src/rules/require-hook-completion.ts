import type { TSESTree } from '@typescript-eslint/types';

import { defineRule } from '../define-rule.ts';
import { chainsOf, chainsOfParam, isSend, isSetter, maySend, replyChains } from '../reply.ts';
import type { Chain } from '../reply.ts';
import { isFunction, parameterIndex, parametersOf, propertyName } from '../roles.ts';
import type { FunctionNode } from '../roles.ts';
import { contains } from '../statements.ts';

/** `(request, { raw }) => raw.end()` answers without `reply`. */
function takesSender(reply: TSESTree.Node | undefined): boolean {
  return (
    reply?.type === 'ObjectPattern' &&
    reply.properties.some(
      (it) =>
        it.type !== 'Property' || /^(?:raw|send|redirect|hijack)$/.test(propertyName(it) ?? ''),
    )
  );
}

/** Whether only one side of an `if` uses `reply`. With two, the conditions may cover every case. */
function isOnlySentInIf(node: TSESTree.Node, chains: Array<Chain>): boolean {
  const statements = node.type === 'BlockStatement' ? node.body : [node];
  const [statement, ...others] = statements.filter((it) =>
    chains.some((chain) => contains(it, chain.start)),
  );
  if (!statement) {
    return !statements.some(({ type }) => type === 'ThrowStatement');
  }
  if (
    statement.type !== 'IfStatement' ||
    others.length > 0 ||
    chains.some((chain) => contains(statement.test, chain.start))
  ) {
    return false;
  }
  const { consequent, alternate } = statement;
  return !alternate || isOnlySentInIf(consequent, chains) || isOnlySentInIf(alternate, chains);
}

export const requireHookCompletion = defineRule({
  name: 'require-hook-completion',
  description: 'Require sync hooks to call `done`, return a promise or reply',
  heuristics: true,
  messages: {
    hangs: 'This `{{role}}` hook never ends: call `done`, make it async, or send a reply.',
    hangsLate: 'This `{{role}}` hook never ends: call `done` or make it async.',
    sometimes:
      'This `{{role}}` hook never ends when it sends no reply: call `done` or make it async.',
    fourth: '`{{role}}` hooks take `done` as the fourth parameter, not the third.',
  },
  create({ sourceCode, tracker, report }) {
    const returning = new Set<TSESTree.Node | undefined>();
    const returned = new Map<TSESTree.Node | undefined, Array<TSESTree.Node>>();
    const functions: Array<TSESTree.Node> = [];

    return {
      ':function': (fn: FunctionNode): void => {
        functions.push(fn);
      },
      // A selector such as `Identifier[name="arguments"]` is slow in Oxlint.
      ReturnStatement({ argument }: TSESTree.ReturnStatement): void {
        if (argument) {
          const fn = functions.at(-1);
          returned.set(fn, [...(returned.get(fn) ?? []), argument]);
        }
      },
      Identifier({ name }: TSESTree.Identifier): void {
        if (name === 'arguments') {
          returning.add(functions.at(-1));
        }
      },
      ThrowStatement({ parent }: TSESTree.ThrowStatement): void {
        if (parent.type === 'BlockStatement' && isFunction(parent.parent)) {
          returning.add(functions.at(-1));
        }
      },
      ':function:exit': (fn: FunctionNode): void => {
        functions.pop();
        if (fn.async || fn.body.type !== 'BlockStatement' || returning.has(fn)) {
          return;
        }
        const role = tracker.roleOf(fn);
        // Fastify waits for the hooks of a request; the application hooks may return nothing.
        const done = parameterIndex(role, 'done');
        if (!role || parameterIndex(role, 'reply') === -1 || done === -1) {
          return;
        }
        if (maySend(role) && takesSender(parametersOf(fn)[parameterIndex(role, 'reply')])) {
          return;
        }
        const isDoneUsed =
          chainsOf(sourceCode, fn, role, 'done').length > 0 ||
          fn.params.some(({ type }) => type === 'RestElement');
        if (isDoneUsed) {
          return;
        }
        const chains = replyChains(sourceCode, fn, role);
        // `return reply.send()` completes the hook only where it runs.
        const isReturned = (returned.get(fn) ?? []).some(
          (it) => !chains.some((chain) => chain.end === it && isSend(chain)),
        );
        if (isReturned) {
          return;
        }
        const senders = chains.filter((chain) => !isSetter(chain));
        if (senders.length > 0) {
          if (isOnlySentInIf(fn.body, senders)) {
            report({ node: fn, messageId: 'sometimes', data: { role } });
          }
          return;
        }
        const isThirdCalled =
          done === 3 &&
          parametersOf(fn).length === 3 &&
          chainsOfParam(sourceCode, fn, 2).some(
            ({ names, start, end }) => names.length === 0 && start !== end,
          );
        const hangs = maySend(role) ? 'hangs' : 'hangsLate';
        report({ node: fn, messageId: isThirdCalled ? 'fourth' : hangs, data: { role } });
      },
    };
  },
});
