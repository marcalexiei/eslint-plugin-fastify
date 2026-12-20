import type { TSESTree } from '@typescript-eslint/types';

import { propertyName } from './roles.ts';

type ObjectProperty = Exclude<TSESTree.ObjectLiteralElement, TSESTree.SpreadElement>;

export function propertyOf(
  node: TSESTree.Node | undefined,
  name: string,
): ObjectProperty | undefined {
  if (node?.type !== 'ObjectExpression') {
    return undefined;
  }
  return node.properties.find(
    (property): property is ObjectProperty =>
      property.type === 'Property' && propertyName(property) === name,
  );
}

/** Whether a route takes WebSocket connections, through `@fastify/websocket`. */
export function isWebsocketRoute(options: TSESTree.Node | undefined): boolean {
  return literalOf(options, 'websocket') === true || !!propertyOf(options, 'wsHandler');
}

/** The literal value of a property, `undefined` when it is missing or computed. */
export function literalOf(node: TSESTree.Node | undefined, name: string): unknown {
  const value = propertyOf(node, name)?.value;
  return value?.type === 'Literal' ? value.value : undefined;
}
