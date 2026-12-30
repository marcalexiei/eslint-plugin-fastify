import type { TSESTree } from '@typescript-eslint/types';
import type { Rule, Scope } from 'eslint';

import { defineRule } from '../define-rule.ts';
import type { Fix } from '../define-rule.ts';
import { renameTo } from '../rename.ts';
import { parameterNames, parametersOf } from '../roles.ts';
import type { FunctionNode, Parameter } from '../roles.ts';
import { lookUp } from '../scope.ts';

type Names = Record<Parameter, Array<string>>;

const DEFAULTS: Omit<Names, 'instance'> = {
  options: ['options', 'opts'],
  request: ['request', 'req'],
  reply: ['reply'],
  payload: ['payload'],
  error: ['error', 'err'],
  done: ['done'],
  socket: ['socket'],
};

/** Renames the variable, unless other files or another variable may see the difference. */
function fixOf(variable: Scope.Variable, owner: TSESTree.Node, name: string): Fix | null {
  const isExported = owner.parent?.parent?.type === 'ExportNamedDeclaration';
  const edits = isExported ? null : renameTo(variable, name);
  const [start, end] = (variable.scope.block as unknown as TSESTree.Node).range;
  return (
    edits &&
    ((fixer): Array<Rule.Fix> => [
      // Covers the scope, so that no other fix in it can take the same name at once.
      fixer.replaceTextRange([start, start], ''),
      ...edits.map(([range, text]) => fixer.replaceTextRange(range, text)),
      fixer.replaceTextRange([end, end], ''),
    ])
  );
}

export const consistentNames = defineRule({
  name: 'consistent-names',
  description: 'Enforce consistent names for Fastify instances and parameters',
  heuristics: true,
  type: 'suggestion',
  fixable: 'code',
  messages: { rename: 'Rename `{{found}}` to `{{name}}`.' },
  schema: [
    {
      type: 'object',
      properties: Object.fromEntries(
        ['instance', ...Object.keys(DEFAULTS)].map((name) => [
          name,
          { type: 'array', items: { type: 'string' }, uniqueItems: true },
        ]),
      ),
      additionalProperties: false,
    },
  ],
  create({ options, sourceCode, tracker, report }) {
    const names: Names = {
      instance: [...tracker.instanceNames, 'app'],
      ...DEFAULTS,
      ...(options[0] as Partial<Names> | undefined),
    };

    const known = new Set(Object.values(names).flat());

    /** In a nested plugin, another name keeps the outer `app` within reach. */
    function isTaken(variable: Scope.Variable, name: string): boolean {
      const id = lookUp(variable.scope, name)?.identifiers[0] as TSESTree.Node | undefined;
      return !!id && tracker.moduleOf(id) !== 'fastify';
    }

    function check(node: TSESTree.Node, owner: TSESTree.Node, kind: Parameter): void {
      const id = node.type === 'AssignmentPattern' ? node.left : node;
      if (id.type !== 'Identifier') {
        return;
      }
      // `_reply` is unused.
      const found = id.name.replace(/^_+/, '');
      const prefix = id.name.slice(0, id.name.length - found.length);
      if (!found || names[kind].length === 0 || names[kind].includes(found)) {
        return;
      }
      const variable = sourceCode
        .getDeclaredVariables(owner)
        .find((it) => it.identifiers.includes(id as never));
      if (!variable || names[kind].some((it) => isTaken(variable, it))) {
        return;
      }
      const name = names[kind]
        .map((it) => `${prefix}${it}`)
        .find((it) => !lookUp(variable.scope, it));
      if (name) {
        report({
          node: id,
          messageId: 'rename',
          data: { name, found: id.name },
          // `(error, reply)`: the wrong name may be a wrong position.
          fix: known.has(found) ? null : fixOf(variable, owner, name),
        });
      }
    }

    return {
      ':function': (fn: FunctionNode): void => {
        const kinds = parameterNames(tracker.roleOf(fn));
        for (const [index, param] of parametersOf(fn).entries()) {
          const kind = kinds[index] ?? (tracker.isInstance(param) ? 'instance' : undefined);
          if (kind) {
            check(param, fn, kind);
          }
        }
      },
      VariableDeclarator(node: TSESTree.VariableDeclarator): void {
        if (tracker.isInstance(node.id)) {
          check(node.id, node, 'instance');
        }
      },
    };
  },
});
