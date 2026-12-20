import type { TSESTree } from '@typescript-eslint/types';
import type { Scope } from 'eslint';

import { lookUp } from './scope.ts';

type Replacement = [range: TSESTree.Range, text: string];

/** The edits that rename a variable, or `null` where that could change what the code does. */
export function renameTo(variable: Scope.Variable, name: string): Array<Replacement> | null {
  const { scope, references, identifiers } = variable;
  const isUnsafe =
    // An undeclared name would now refer to the variable.
    scope.through.some(({ identifier }) => identifier.name === name) ||
    references.some(({ from }) => lookUp(from, name, scope));
  if (isUnsafe) {
    return null;
  }

  const nodes = new Set([...identifiers, ...references.map(({ identifier }) => identifier)]);
  const edits: Array<Replacement> = [];
  for (const node of nodes as Set<unknown> as Set<TSESTree.Identifier>) {
    const { parent } = node;
    if (parent.type === 'ExportSpecifier' || isShorthandDefault(node)) {
      return null;
    }
    // The range of a parameter includes its type.
    const range: TSESTree.Range = [node.range[0], node.range[0] + node.name.length];
    const isShorthand = parent.type === 'Property' && parent.shorthand;
    edits.push([range, isShorthand ? `${node.name}: ${name}` : name]);
  }
  return edits;
}

/** `({ app = 1 } = x)` */
function isShorthandDefault({ parent }: TSESTree.Identifier): boolean {
  return (
    parent.type === 'AssignmentPattern' &&
    parent.parent.type === 'Property' &&
    parent.parent.shorthand
  );
}
