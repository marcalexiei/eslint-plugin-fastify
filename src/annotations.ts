import type { TSESTree } from '@typescript-eslint/types';

import type { SourceCode } from './define-rule.ts';
import { asRole, isFunction, parametersOf } from './roles.ts';
import type { FunctionNode, Role } from './roles.ts';
import { findVariable, isTypeAssertion, moduleOf } from './scope.ts';

/** The names in a type: two in `Server | FastifyInstance`. */
function namesIn(type: TSESTree.Node | undefined): Array<TSESTree.EntityName> {
  if (type?.type === 'TSUnionType' || type?.type === 'TSIntersectionType') {
    return type.types.flatMap((it) => namesIn(it));
  }
  return type?.type === 'TSTypeReference' ? [type.typeName] : [];
}

function typeOf(node: TSESTree.Node): TSESTree.Node | undefined {
  const annotation = 'typeAnnotation' in node ? node.typeAnnotation : undefined;
  return annotation?.type === 'TSTypeAnnotation'
    ? annotation.typeAnnotation
    : (annotation ?? undefined);
}

/** The names in the type of a variable, property or assertion. */
export function annotationsOf(node: TSESTree.Node): Array<TSESTree.EntityName> {
  return namesIn(typeOf(node));
}

/** `FastifyInstance` in `FastifyInstance` and `fastify.FastifyInstance`. */
function typeName(name: TSESTree.EntityName): string {
  if (name.type === 'TSQualifiedName') {
    return name.right.name;
  }
  return name.type === 'Identifier' ? name.name : '';
}

export function hasType(node: TSESTree.Node, pattern: RegExp): boolean {
  return annotationsOf(node).some((it) => pattern.test(typeName(it)));
}

/** What a name stands for in this file: `FastifyInstance` in `type App = FastifyInstance`. */
function aliasedBy(sourceCode: SourceCode, name: TSESTree.EntityName): Array<TSESTree.EntityName> {
  const variable = name.type === 'Identifier' ? findVariable(sourceCode, name) : undefined;
  const alias = variable?.defs[0]?.node as TSESTree.Node | undefined;
  return alias?.type === 'TSTypeAliasDeclaration' ? namesIn(alias.typeAnnotation) : [];
}

/** `FastifyInstance`, and what projects derive from it, such as `FastifyInstanceWithZod`. */
export function isInstanceType(sourceCode: SourceCode, node: TSESTree.Node): boolean {
  const names = new Set(annotationsOf(node));
  // A set also visits what is added on the way, and each name once.
  for (const name of names) {
    // `FastifyLoggerInstance` is a logger, `FastifyRedisNamespacedInstance` a client.
    if (/^Fastify(?!Logger|Redis|Valkey)\w*Instance/.test(typeName(name))) {
      return true;
    }
    for (const it of aliasedBy(sourceCode, name)) {
      names.add(it);
    }
  }
  return false;
}

/** `ms: number` */
export function isPrimitive(node: TSESTree.Node): boolean {
  return /^TS(?:BigInt|Boolean|Number|String)Keyword$/.test(typeOf(node)?.type ?? '');
}

/** The type of the function that returns `node`. */
function returnTypeOf({ parent }: TSESTree.Node): TSESTree.Node | undefined {
  let fn = parent;
  if (fn?.type === 'ReturnStatement') {
    while (!isFunction(fn) && fn.type !== 'Program') {
      fn = fn.parent;
    }
  }
  return fn?.type === 'ArrowFunctionExpression' || (fn !== parent && isFunction(fn))
    ? fn.returnType?.typeAnnotation
    : undefined;
}

/** `Item` in `Item[]` and `Array<Item>`. */
function itemOf(type: TSESTree.Node | undefined): TSESTree.Node | undefined {
  if (type?.type === 'TSArrayType') {
    return type.elementType;
  }
  return type?.type === 'TSTypeReference' && /^(?:Readonly)?Array$/.test(typeName(type.typeName))
    ? type.typeArguments?.params[0]
    : undefined;
}

/** The type written for a value: `const x: Type = value`, also with `as` or `satisfies`, or returned. */
function typeGivenTo(node: TSESTree.Node): TSESTree.Node | undefined {
  const { parent } = node;
  if (parent?.type === 'VariableDeclarator') {
    return typeOf(parent.id);
  }
  if (parent?.type === 'ArrayExpression') {
    return itemOf(typeGivenTo(parent));
  }
  return parent && (isTypeAssertion(parent) || parent.type === 'PropertyDefinition')
    ? typeOf(parent)
    : returnTypeOf(node);
}

/** `RouteOptions` alone could be Hapi's, and `RouteHandler` Hono's. */
function isFastifyType(sourceCode: SourceCode, name: TSESTree.EntityName): boolean {
  return moduleOf(sourceCode, name.type === 'TSQualifiedName' ? name.left : name) === 'fastify';
}

/** `const plugin: FastifyPluginAsync = async (app) => {}` */
export function isAnnotatedPlugin(fn: FunctionNode): boolean {
  return namesIn(typeGivenTo(fn)).some((it) =>
    /^FastifyPlugin(?:Async|Callback|$)/.test(typeName(it)),
  );
}

/** `const options: RouteOptions = {}` */
export function isAnnotatedRoute(sourceCode: SourceCode, node: TSESTree.Node): boolean {
  return namesIn(typeGivenTo(node)).some(
    (it) =>
      /^Route(?:Shorthand)?Options(?:WithHandler)?$/.test(typeName(it)) &&
      isFastifyType(sourceCode, it),
  );
}

const RETURNS_SIGNAL = /\breturn (?:false|null|true|undefined)\b/;

/** The role that the types of a function tell, whether or not this file uses it. */
export function annotatedRoleOf(sourceCode: SourceCode, fn: FunctionNode): Role | undefined {
  for (const it of namesIn(typeGivenTo(fn))) {
    const name = typeName(it);
    // `preHandlerHookHandler`, `preHandlerAsyncHookHandler`
    const hook = asRole(/^(?<hook>\w+?)(?:Async|Meta)?HookHandler$/.exec(name)?.groups?.hook);
    if (hook) {
      return hook;
    }
    if (/^RouteHandler(?:Method)?$/.test(name) && isFastifyType(sourceCode, it)) {
      return 'handler';
    }
  }
  const [request, reply, done, ...others] = parametersOf(fn);
  const isTyped =
    !!request &&
    !!reply &&
    others.length === 0 &&
    hasType(request, /^FastifyRequest/) &&
    hasType(reply, /^FastifyReply/) &&
    // In Nest, `@Res() reply` leaves the reply to the method.
    !sourceCode.text.includes('@nestjs/');
  if (!isTyped) {
    return undefined;
  }
  if (done) {
    // The hooks that take these parameters follow the same rules.
    return hasType(done, /^HookHandlerDoneFunction$/) ? 'preHandler' : undefined;
  }
  // Not a helper, which returns `reply` or `false` to its caller.
  return fn.async && !RETURNS_SIGNAL.test(sourceCode.getText(fn.body)) ? 'handler' : undefined;
}
