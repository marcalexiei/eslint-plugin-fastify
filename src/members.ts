import type { TSESTree } from '@typescript-eslint/types';

import type { SourceCode } from './define-rule.ts';

/** The class whose `this` is used. */
export function classOf(node: TSESTree.ThisExpression): TSESTree.ClassBody | undefined {
  let parent: TSESTree.Node = node;
  while (parent.type !== 'Program') {
    if (parent.type === 'ClassBody') {
      return parent;
    }
    ({ parent } = parent);
  }
  return undefined;
}

/** What `this.app` is: the properties that declare it, and the values it is given at the top of a method. */
export function sourcesOfMember(
  sourceCode: SourceCode,
  { body }: TSESTree.ClassBody,
  name: string,
): Array<TSESTree.Node> {
  return body
    .flatMap((member): Array<TSESTree.Node | null> => {
      if (member.type.endsWith('PropertyDefinition') && 'key' in member) {
        return sourceCode.getText(member.key) === name ? [member, member.value] : [];
      }
      if (member.type !== 'MethodDefinition') {
        return [];
      }
      return [
        // `constructor(private app: FastifyInstance) {}`
        ...member.value.params
          .map((it) => (it.type === 'TSParameterProperty' ? it.parameter : null))
          .filter((it) => it?.type === 'Identifier' && it.name === name),
        // An overload has no body.
        ...(member.value.body?.body ?? []).map((it) =>
          it.type === 'ExpressionStatement' &&
          it.expression.type === 'AssignmentExpression' &&
          sourceCode.getText(it.expression.left) === `this.${name}`
            ? it.expression.right
            : null,
        ),
      ];
    })
    .filter((it) => it !== null);
}
