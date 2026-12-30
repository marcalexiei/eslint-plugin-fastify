import type { TSESTree } from '@typescript-eslint/types';
import type { Scope } from 'eslint';

import {
  annotatedRoleOf,
  annotationsOf,
  isAnnotatedPlugin,
  isAnnotatedRoute,
  isInstanceType,
  isPrimitive,
} from './annotations.ts';
import type { SourceCode } from './define-rule.ts';
import { classOf, sourcesOfMember } from './members.ts';
import { literalOf } from './objects.ts';
import { createResolver } from './resolver.ts';
import { asRole, parametersOf, propertyName, ROUTE_METHODS } from './roles.ts';
import type { FunctionNode, Role } from './roles.ts';
import { findVariable, isTypeAssertion, moduleOf, resultOf } from './scope.ts';
import {
  isFastifyCall,
  isUsedAsInstance,
  mayUseFastify,
  isOwnChain,
  RETURNS_INSTANCE,
} from './usage.ts';

const OTHER_SERVERS =
  /^(?:(?:node:)?(?:https?|http2|net|tls)|elysia|@nestjs\/.+|express|h3|(?:@hapi\/)?hapi|hono|(?:io)?redis|koa|polka|restify|vite)$/;

export interface Tracker {
  /** The names that the settings accept for an instance. */
  instanceNames: Array<string>;
  isInstance: (node: TSESTree.Node) => boolean;
  /** Which of `METHODS` is called on a Fastify instance, if `node` is such a call. */
  methodOf: (node: TSESTree.Node | undefined) => string | undefined;
  /** The options of a route declaration: `route(options)` or `get(url, options)`. */
  routeOptionsOf: (node: TSESTree.CallExpression) => TSESTree.Node | undefined;
  /** The module an expression comes from, through an import, `require()` or `import()`. */
  moduleOf: (node: TSESTree.Node | undefined) => string | undefined;
  roleOf: (fn: FunctionNode) => Role | undefined;
  /** Whether a function is the value of `decorate(name, value)`. */
  isDecorator: (fn: FunctionNode) => boolean;
  /** Whether a plugin is exported as is, so without `fastify-plugin`. */
  isDefaultExport: (fn: FunctionNode) => boolean;
}

/** The methods the rules ask about: `items.map()` needs no scope analysis. */
const METHODS: ReadonlySet<string | undefined> = new Set([
  'addHook',
  'decorate',
  'register',
  'route',
  'setErrorHandler',
  'setNotFoundHandler',
]);

/** The name of the called method, if a rule asks about it. */
function relevantName({ callee, arguments: args }: TSESTree.CallExpression): string | undefined {
  const name = callee.type === 'MemberExpression' ? propertyName(callee) : undefined;
  // `map.get(key)` is not a route.
  return METHODS.has(name) || (ROUTE_METHODS.has(name) && args.length > 1) ? name : undefined;
}

function routeOptionsOf(
  { arguments: [first, options, handler] }: TSESTree.CallExpression,
  method: string | undefined,
): TSESTree.Node | undefined {
  if (method === 'route') {
    return first;
  }
  // `app.get(Token, { strict: false })` is something else.
  const hasHandler =
    !!handler ||
    options?.type !== 'ObjectExpression' ||
    options.properties.some((it) => it.type !== 'Property' || propertyName(it) === 'handler');
  return ROUTE_METHODS.has(method) && hasHandler ? options : undefined;
}

function isHandlerMethod(method: string | undefined): boolean {
  return method === 'setNotFoundHandler' || ROUTE_METHODS.has(method);
}

/** With `websocket: true`, `@fastify/websocket` calls the handler with a socket. */
function handlerRole(options: TSESTree.Node | undefined): Role {
  return literalOf(options, 'websocket') === true ? 'wsHandler' : 'handler';
}

function roleOfProperty(property: TSESTree.Property): Role | undefined {
  const role = asRole(propertyName(property));
  return role === 'handler' ? handlerRole(property.parent) : role;
}

const trackers = new WeakMap<object, Tracker>();
let last: { text?: string; settings?: object; mayUse?: boolean } = {};

/** One tracker per file, shared by every rule. Oxlint reuses `sourceCode`, so the AST is the key. */
export function getTracker(
  sourceCode: SourceCode,
  settings: Record<string, unknown>,
): Tracker | undefined {
  const { text } = sourceCode;
  const { instanceNames = ['fastify'] } = (settings.fastify ?? {}) as {
    instanceNames?: string | Array<string>;
  };
  const names = [instanceNames].flat();
  if (text !== last.text || settings !== last.settings) {
    last = { text, settings, mayUse: mayUseFastify(text, names) };
  }
  if (!last.mayUse) {
    return undefined;
  }
  // Only now: Oxlint builds the AST when it is first read.
  const { ast } = sourceCode;
  let tracker = trackers.get(ast);
  if (!tracker) {
    tracker = createTracker(sourceCode, names);
    trackers.set(ast, tracker);
  }
  return tracker;
}

/** Where the value of an expression is stored: `x` in `const x = value` and `function x() {}`. */
function nameOf(node: TSESTree.Node): TSESTree.Node | null {
  if (node.type === 'FunctionDeclaration') {
    return node.id;
  }
  const { parent } = node;
  return parent?.type === 'VariableDeclarator' && parent.init === node ? parent.id : null;
}

function isFromOther(sourceCode: SourceCode, node: TSESTree.Node | undefined): boolean {
  return (
    OTHER_SERVERS.test(moduleOf(sourceCode, node) ?? '') ||
    // `createServer().once()`
    (node?.type === 'MemberExpression' &&
      node.object.type === 'CallExpression' &&
      isFromOther(sourceCode, node.object.callee))
  );
}

/** `const server = http.createServer()`: the name may be configured, but this is not Fastify. */
function isOtherServer(sourceCode: SourceCode, { defs, references }: Scope.Variable): boolean {
  return (
    defs.some((def) => {
      const types = annotationsOf(def.name as TSESTree.Node);
      return types.some((it) =>
        isFromOther(sourceCode, it.type === 'TSQualifiedName' ? it.left : it),
      );
    }) ||
    references.some(({ identifier, writeExpr }) => {
      const { parent } = identifier as TSESTree.Node;
      // Not `const { app } = new Server()`
      if (parent?.type !== 'VariableDeclarator' && parent?.type !== 'AssignmentExpression') {
        return false;
      }
      const value = writeExpr as TSESTree.Node | null | undefined;
      const node = value?.type === 'AwaitExpression' ? value.argument : value;
      return (
        (node?.type === 'NewExpression' &&
          sourceCode.getText(node.callee) !== 'Fastify' &&
          moduleOf(sourceCode, node.callee) !== 'fastify') ||
        (node?.type === 'CallExpression' && isFromOther(sourceCode, node.callee))
      );
    })
  );
}

function isExport(sourceCode: SourceCode, { parent }: TSESTree.Node): boolean {
  return (
    parent?.type === 'ExportDefaultDeclaration' ||
    parent?.type === 'TSExportAssignment' ||
    (parent?.type === 'AssignmentExpression' &&
      sourceCode.getText(parent.left) === 'module.exports')
  );
}

/** The rules ask the same questions about each node. */
function cached<Node, Answer>(compute: (node: Node) => Answer): (node: Node) => Answer {
  const answers = new Map<Node, Answer>();
  return (node) => {
    if (!answers.has(node)) {
      answers.set(node, compute(node));
    }
    return answers.get(node) as Answer;
  };
}

function createTracker(sourceCode: SourceCode, instanceNames: Array<string>): Tracker {
  const resolve = createResolver();

  function isInstance(node: TSESTree.Node | null | undefined): boolean {
    if (node && isTypeAssertion(node)) {
      return isInstanceType(sourceCode, node) || isInstance(node.expression);
    }
    // `await app.register()` gives the instance too.
    if (node?.type === 'AwaitExpression') {
      return isInstance(node.argument);
    }
    if (node?.type === 'CallExpression' || node?.type === 'NewExpression') {
      const { callee } = node;
      const result = resultOf(sourceCode, callee);
      return (
        moduleOf(sourceCode, callee) === 'fastify' ||
        (!!result && resolve(result, () => isInstance(result))) ||
        (callee.type === 'MemberExpression' &&
          RETURNS_INSTANCE.test(propertyName(callee) ?? '') &&
          isCalledOnInstance(callee.object, node))
      );
    }
    if (node?.type === 'MemberExpression' && node.object.type === 'ThisExpression') {
      const body = classOf(node.object);
      const name = sourceCode.getText(node.property);
      return (
        !!body &&
        resolve(`${body.range[0]} ${name}`, () =>
          sourcesOfMember(sourceCode, body, name).some(
            (it) => isInstanceType(sourceCode, it) || isInstance(it),
          ),
        )
      );
    }
    const variable = node?.type === 'Identifier' && findVariable(sourceCode, node);
    return !!variable && resolve(variable, () => isInstanceVariable(variable));
  }

  /** `context.app.decorateRequest()` tells enough, but a variable may be a known other server. */
  function isCalledOnInstance(
    object: TSESTree.Node,
    call: TSESTree.CallExpression | TSESTree.NewExpression,
  ): boolean {
    if (isInstance(object)) {
      return true;
    }
    // The hooks of `app.graphql` have the names of Fastify's.
    const isOwn =
      object.type === 'MemberExpression' &&
      (propertyName(object) === 'graphql' || isInstance(object.object));
    return (
      !isOwn &&
      (object.type === 'MemberExpression' || object.type === 'CallExpression') &&
      isFastifyCall(call) &&
      !isFromOther(sourceCode, call.callee)
    );
  }

  function isInstanceVariable(variable: Scope.Variable): boolean {
    const { name, defs, references } = variable;
    const [def] = defs;
    if (!def) {
      return false;
    }
    if (isInstanceType(sourceCode, def.name as TSESTree.Node)) {
      return true;
    }
    if (isOtherServer(sourceCode, variable) || isPrimitive(def.name as TSESTree.Node)) {
      return false;
    }
    if (instanceNames.includes(name) || references.some((it) => isUsedAsInstance(it))) {
      return true;
    }
    if (def.type === 'Parameter') {
      const fn = def.node as unknown as FunctionNode;
      const index = parametersOf(fn).indexOf(def.name as never);
      return (
        index !== -1 &&
        ((index === 0 && roleOf(fn) === 'plugin') ||
          // `setup(app)`
          usagesOf(fn).some(
            (it) =>
              it.parent?.type === 'CallExpression' &&
              it.parent.callee === it &&
              isInstance(it.parent.arguments[index]),
          ))
      );
    }
    // `let app; app = fastify()`, then maybe `app = app.register()`
    const writes = references.filter(
      (reference) => reference.isWrite() && !isOwnChain(sourceCode, reference, variable),
    );
    return (
      def.type === 'Variable' &&
      defs.length === 1 &&
      writes.length > 0 &&
      writes.every(
        ({ identifier, writeExpr }) =>
          /^(?:VariableDeclarator|AssignmentExpression)$/.test(
            (identifier as TSESTree.Node).parent?.type ?? '',
          ) && isInstance(writeExpr as TSESTree.Node | null | undefined),
      )
    );
  }

  /** The places an expression is used: where it is written, and every reference to its variable. */
  function usagesOf(node: TSESTree.Node): Array<TSESTree.Node> {
    const id = nameOf(node);
    const references =
      id?.type === 'Identifier' ? (findVariable(sourceCode, id)?.references ?? []) : [];
    return [
      node,
      ...references
        .map((reference) => reference.identifier as TSESTree.Node)
        .filter((identifier) => identifier !== id),
    ];
  }

  function roleOf(fn: FunctionNode): Role | undefined {
    if (isAnnotatedPlugin(fn)) {
      return 'plugin';
    }
    for (const usage of usagesOf(fn)) {
      const role = roleOfUsage(usage, fn);
      if (role) {
        return role;
      }
    }
    return annotatedRoleOf(sourceCode, fn);
  }

  function roleOfUsage(usage: TSESTree.Node, fn: FunctionNode): Role | undefined {
    const node = usage.parent?.type === 'ArrayExpression' ? usage.parent : usage;
    const { parent } = node;

    if (parent?.type === 'CallExpression') {
      return roleOfArgument(parent, node);
    }

    if (parent?.type === 'Property' && parent.parent.type === 'ObjectExpression') {
      const role = roleOfProperty(parent);
      return role && usagesOf(parent.parent).some((it) => isRouteOptions(it)) ? role : undefined;
    }

    return isExport(sourceCode, node) && isInstance(parametersOf(fn)[0]) ? 'plugin' : undefined;
  }

  function isInstanceCall(node: TSESTree.CallExpression): boolean {
    return node.callee.type === 'MemberExpression' && isCalledOnInstance(node.callee.object, node);
  }

  function methodOf(
    node: TSESTree.Node | undefined,
    isCalled = isInstanceCall,
  ): string | undefined {
    const name = node?.type === 'CallExpression' && relevantName(node);
    return name && isCalled(node) ? name : undefined;
  }

  function roleOfArgument(call: TSESTree.CallExpression, node: TSESTree.Node): Role | undefined {
    const [first, second] = call.arguments;
    if (first === node && moduleOf(sourceCode, call.callee) === 'fastify-plugin') {
      return 'plugin';
    }
    const method = methodOf(call);
    if (method === 'register') {
      return first === node ? 'plugin' : undefined;
    }
    if (method === 'addHook') {
      return second === node && first?.type === 'Literal' ? asRole(first.value) : undefined;
    }
    if (method === 'setErrorHandler') {
      return 'errorHandler';
    }
    return isHandlerMethod(method) && call.arguments.at(-1) === node
      ? handlerRole(second)
      : undefined;
  }

  function isRouteOptions(node: TSESTree.Node): boolean {
    const method = methodOf(node.parent);
    return method === 'route' || isHandlerMethod(method) || isAnnotatedRoute(sourceCode, node);
  }

  // Only for the rules: while an answer is being worked out, others may still change.
  const isKnownCall = cached(isInstanceCall);
  return {
    instanceNames,
    isInstance,
    methodOf: (node) => methodOf(node, isKnownCall),
    routeOptionsOf: (call) => routeOptionsOf(call, methodOf(call, isKnownCall)),
    moduleOf: (node) => moduleOf(sourceCode, node),
    roleOf: cached(roleOf),
    isDecorator: (fn) => usagesOf(fn).some(({ parent }) => methodOf(parent) === 'decorate'),
    isDefaultExport: (fn) => usagesOf(fn).some((it) => isExport(sourceCode, it)),
  };
}
