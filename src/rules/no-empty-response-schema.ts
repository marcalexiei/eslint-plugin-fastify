import type { TSESTree } from '@typescript-eslint/types';

import { defineRule } from '../define-rule.ts';
import { propertyOf } from '../objects.ts';
import { propertyName } from '../roles.ts';
import { unwrap } from '../scope.ts';

type Schema = TSESTree.Node | null | undefined;

/** The keywords that say which properties are sent. */
const CONTENTS = new Set([
  '$ref',
  'additionalProperties',
  'allOf',
  'anyOf',
  'if',
  'oneOf',
  'patternProperties',
  'properties',
]);

function valueOf(node: Schema, name: string): Schema {
  return unwrap(propertyOf(unwrap(node) ?? undefined, name)?.value);
}

function valuesOf(node: Schema): Array<Schema> {
  const object = unwrap(node);
  return object?.type === 'ObjectExpression'
    ? object.properties.map((it) => (it.type === 'Property' ? it.value : undefined))
    : [];
}

function elementsOf(node: Schema): Array<Schema> {
  return node?.type === 'ArrayExpression' ? node.elements : [node];
}

function isEmpty(schema: TSESTree.ObjectExpression): boolean {
  const isObject = elementsOf(valueOf(schema, 'type')).some(
    (it) => it?.type === 'Literal' && it.value === 'object',
  );
  return (
    isObject &&
    schema.properties.every(
      (it) => it.type === 'Property' && !it.computed && !CONTENTS.has(propertyName(it) ?? ''),
    )
  );
}

/** The schemas without contents in a schema. Not in `allOf`, where another one may have them. */
function emptySchemasIn(node: Schema): Array<TSESTree.ObjectExpression> {
  const schema = unwrap(node);
  if (schema?.type !== 'ObjectExpression') {
    return [];
  }
  if (isEmpty(schema)) {
    return [schema];
  }
  return [
    ...valuesOf(valueOf(schema, 'properties')),
    ...valuesOf(valueOf(schema, 'patternProperties')),
    valueOf(schema, 'additionalProperties'),
    ...['items', 'anyOf', 'oneOf'].flatMap((name) => elementsOf(valueOf(schema, name))),
  ].flatMap((it) => emptySchemasIn(it));
}

export const noEmptyResponseSchema = defineRule({
  name: 'no-empty-response-schema',
  description: 'Disallow response objects without `properties`',
  heuristics: true,
  messages: {
    empty:
      'This object is always sent as `{}`: list its `properties`, or set `additionalProperties: true`.',
  },
  create({ sourceCode, tracker, report }) {
    // `setSerializerCompiler()` and the `serializerCompiler` option: another serializer may keep everything.
    const hasSerializer = sourceCode.text.includes('erializerCompiler');

    return {
      CallExpression(call: TSESTree.CallExpression): void {
        if (hasSerializer) {
          return;
        }
        const response = valueOf(valueOf(tracker.routeOptionsOf(call), 'schema'), 'response');
        if (response?.type !== 'ObjectExpression') {
          return;
        }
        for (const property of response.properties) {
          // These have no body.
          if (property.type !== 'Property' || /^(?:204|3)/.test(propertyName(property) ?? '')) {
            continue;
          }
          const contents = valuesOf(valueOf(property.value, 'content'));
          const schemas = [property.value, ...contents.map((it) => valueOf(it, 'schema'))];
          for (const node of schemas.flatMap((it) => emptySchemasIn(it))) {
            report({ node, messageId: 'empty' });
          }
        }
      },
    };
  },
});
