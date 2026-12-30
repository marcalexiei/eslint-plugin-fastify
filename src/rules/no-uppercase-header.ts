import type { TSESTree } from '@typescript-eslint/types';

import { defineRule } from '../define-rule.ts';
import { chainsOf } from '../reply.ts';
import { propertyName } from '../roles.ts';
import type { FunctionNode } from '../roles.ts';

export const noUppercaseHeader = defineRule({
  name: 'no-uppercase-header',
  description: 'Disallow capital letters in request header names',
  heuristics: true,
  fixable: 'code',
  messages: {
    uppercase: '`{{name}}` is always `undefined`: Node.js lowercases header names.',
  },
  create({ sourceCode, tracker, report }) {
    const reads: Array<[name: string, property: TSESTree.Node]> = [];
    const written = new Set<string | undefined>();

    return {
      // `request.headers['X-User'] = user`
      AssignmentExpression({ left }: TSESTree.AssignmentExpression): void {
        if (
          left.type === 'MemberExpression' &&
          left.object.type === 'MemberExpression' &&
          propertyName(left.object) === 'headers'
        ) {
          written.add(propertyName(left));
        }
      },
      ':function': (fn: FunctionNode): void => {
        for (const { start } of chainsOf(sourceCode, fn, tracker.roleOf(fn), 'request')) {
          const read = start.parent;
          const header = read?.parent;
          if (
            read?.type !== 'MemberExpression' ||
            propertyName(read) !== 'headers' ||
            header?.type !== 'MemberExpression' ||
            header.object !== read
          ) {
            continue;
          }
          const name = propertyName(header);
          // `hasOwnProperty` is not a header.
          if (name && /[A-Z]/.test(name) && !(name in {})) {
            reads.push([name, header.property]);
          }
        }
      },
      'Program:exit': (): void => {
        for (const [name, property] of reads) {
          if (written.has(name)) {
            continue;
          }
          report({
            node: property,
            messageId: 'uppercase',
            data: { name },
            fix: (fixer) => fixer.replaceText(property, sourceCode.getText(property).toLowerCase()),
          });
        }
      },
    };
  },
});
