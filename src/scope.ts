import type { TSESTree } from '@typescript-eslint/types';
import type { Scope } from 'eslint';

import type { SourceCode } from './define-rule.ts';
import { isFunction } from './roles.ts';
import type { FunctionNode } from './roles.ts';

/** The variable that `name` refers to in a scope, looking no further than `last`. */
export function lookUp(
  from: Scope.Scope,
  name: string,
  last?: Scope.Scope,
): Scope.Variable | undefined {
  for (let scope: Scope.Scope | null = from; scope; scope = scope === last ? null : scope.upper) {
    const variable = scope.set.get(name);
    if (variable) {
      return variable;
    }
  }
  return undefined;
}

export function findVariable(
  sourceCode: SourceCode,
  node: TSESTree.Identifier,
): Scope.Variable | undefined {
  return lookUp(sourceCode.getScope(node), node.name);
}

/** The function that a name refers to, when it is in the same file. */
export function functionNamed(
  sourceCode: SourceCode,
  node: TSESTree.Node,
): FunctionNode | undefined {
  const def = node.type === 'Identifier' ? findVariable(sourceCode, node)?.defs[0] : undefined;
  const fn = (def?.type === 'Variable' ? def.node.init : def?.node) as TSESTree.Node | undefined;
  // An overload or `declare function` has no body.
  return def?.type !== 'Parameter' && fn?.type !== 'TSDeclareFunction' && isFunction(fn)
    ? fn
    : undefined;
}

/** What `build()` gives, when `build` is in the same file and ends with a `return`. */
export function resultOf(sourceCode: SourceCode, callee: TSESTree.Node): TSESTree.Node | null {
  const fn = functionNamed(sourceCode, callee);
  if (!fn) {
    return null;
  }
  if (fn.body.type !== 'BlockStatement') {
    return fn.body;
  }
  const last = fn.body.body.at(-1);
  return last?.type === 'ReturnStatement' ? last.argument : null;
}

/** Whether `node` runs as part of `fn`, not of a function nested in it. */
export function isDirectlyIn(
  sourceCode: SourceCode,
  node: TSESTree.Node,
  fn: FunctionNode,
): boolean {
  return sourceCode.getScope(node).variableScope.block === (fn as never);
}

export function isTypeAssertion(
  node: TSESTree.Node,
): node is TSESTree.TSAsExpression | TSESTree.TSNonNullExpression | TSESTree.TSSatisfiesExpression {
  return /^TS(?:As|NonNull|Satisfies)Expression$/.test(node.type);
}

/** `node` without the type assertions around it. */
export function unwrap(node: TSESTree.Node | null | undefined): TSESTree.Node | null | undefined {
  return node && isTypeAssertion(node) ? unwrap(node.expression) : node;
}

/** `node` without the property reads, `await` and type assertions around it. */
function rootOf(node: TSESTree.Node | null | undefined): TSESTree.Node | null | undefined {
  if (node?.type === 'MemberExpression') {
    return rootOf(node.object);
  }
  if (node?.type === 'AwaitExpression') {
    return rootOf(node.argument);
  }
  return node && isTypeAssertion(node) ? rootOf(node.expression) : node;
}

function loadedModule(node: TSESTree.Node | null | undefined): string | undefined {
  const isRequire =
    node?.type === 'CallExpression' &&
    node.callee.type === 'Identifier' &&
    node.callee.name === 'require';
  const source = node?.type === 'ImportExpression' ? node.source : isRequire && node.arguments[0];
  return source && source.type === 'Literal' ? String(source.value) : undefined;
}

export function moduleOf(
  sourceCode: SourceCode,
  node: TSESTree.Node | null | undefined,
  seen: ReadonlyArray<Scope.Variable> = [],
): string | undefined {
  const root = rootOf(node);
  if (root?.type !== 'Identifier') {
    return loadedModule(root);
  }
  const variable = findVariable(sourceCode, root);
  // `var a = b; var b = a`
  if (!variable || seen.includes(variable)) {
    return undefined;
  }
  const [def] = variable.defs;
  if (def?.type === 'Variable') {
    return moduleOf(sourceCode, def.node.init as TSESTree.Node | null, [...seen, variable]);
  }
  if (def?.type !== 'ImportBinding') {
    return undefined;
  }
  const declaration = def.parent as unknown as
    | TSESTree.ImportDeclaration
    | TSESTree.TSImportEqualsDeclaration;
  if (declaration.type === 'ImportDeclaration') {
    return declaration.source.value;
  }
  const { moduleReference } = declaration;
  return moduleReference.type === 'TSExternalModuleReference'
    ? moduleReference.expression.value
    : undefined;
}
