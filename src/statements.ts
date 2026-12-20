import type { TSESTree } from '@typescript-eslint/types';

/** Whether `inner` lies within `outer`. */
export function contains(
  outer: Pick<TSESTree.Node, 'range'>,
  inner: Pick<TSESTree.Node, 'range'>,
): boolean {
  return outer.range[0] <= inner.range[0] && inner.range[1] <= outer.range[1];
}

/** The statements after `statement` in the same block. */
export function statementsBelow(statement: TSESTree.Node): Array<TSESTree.Node> {
  const { parent } = statement;
  return parent?.type === 'BlockStatement' || parent?.type === 'Program'
    ? parent.body.slice(parent.body.indexOf(statement as never) + 1)
    : [];
}

/** The statement that is only `node`, or `void node`. */
export function statementOf({ parent }: TSESTree.Node): TSESTree.ExpressionStatement | undefined {
  const isVoid = parent?.type === 'UnaryExpression' && parent.operator === 'void';
  const statement = isVoid ? parent.parent : parent;
  return statement?.type === 'ExpressionStatement' ? statement : undefined;
}

export function isExit({ type }: TSESTree.Node): boolean {
  return type === 'ReturnStatement' || type === 'ThrowStatement';
}

/** The statements that always run after `statement`, up to the first `return` or `throw`. Stops at the loop around it. */
export function statementsAfter(statement: TSESTree.Node): Array<TSESTree.Node> {
  const found: Array<TSESTree.Node> = [];
  let node: TSESTree.Node | undefined = statement;
  while (
    node &&
    (node === statement ||
      /^(?:BlockStatement|IfStatement|CatchClause|TryStatement)$/.test(node.type))
  ) {
    const { parent }: TSESTree.Node = node;
    if (parent?.type === 'TryStatement' && parent.finalizer && parent.finalizer !== node) {
      found.push(...parent.finalizer.body);
    }
    found.push(...statementsBelow(node));
    const exit = found.findIndex((it) => isExit(it));
    if (exit !== -1) {
      return found.slice(0, exit + 1);
    }
    node = parent;
  }
  return found;
}
