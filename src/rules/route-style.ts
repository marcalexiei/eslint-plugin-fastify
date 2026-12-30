import type { TSESTree } from '@typescript-eslint/types';
import type { Rule } from 'eslint';

import { defineRule } from '../define-rule.ts';
import { literalOf, propertyOf } from '../objects.ts';
import { isFunction, ROUTE_METHODS } from '../roles.ts';
import { contains } from '../statements.ts';

type Range = TSESTree.Range;

export const routeStyle = defineRule({
  name: 'route-style',
  description: 'Enforce one way to declare routes',
  heuristics: true,
  type: 'suggestion',
  fixable: 'code',
  messages: {
    shorthand: 'Use `.{{method}}(url, options, handler)`.',
    handlerLast: 'Pass the handler last, not in the options.',
    route: "Use `.route({ method: '{{method}}', url, handler })`.",
  },
  schema: [{ enum: ['shorthand', 'route'] }],
  create({ options: [style = 'shorthand'], sourceCode, tracker, report }) {
    const textOf = (node: TSESTree.Node): string => sourceCode.getText(node);

    const entry = (name: string, node: TSESTree.Node): string =>
      textOf(node) === name ? name : `${name}: ${textOf(node)}`;

    /** Replaces the arguments, unless a comment outside the `kept` nodes would be lost. */
    function argumentsFix(
      call: TSESTree.CallExpression,
      kept: Array<TSESTree.Node>,
      text: string,
    ): [Range, string] | null {
      const first = call.arguments.at(0);
      const last = call.arguments.at(-1);
      if (!first || !last) {
        return null;
      }
      const range: Range = [first.range[0], last.range[1]];
      const losesComment = sourceCode
        .getCommentsInside(call)
        .some(
          (comment) => contains({ range }, comment) && !kept.some((it) => contains(it, comment)),
        );
      const before = textOf(call).slice(0, first.range[0] - call.range[0]);
      const after = textOf(call).slice(last.range[1] - call.range[1]);
      // `get(('/'))`: the range of a node leaves out its parentheses.
      if (/\(\s*\($/.test(before.trimEnd()) || /\)[\s,]*\)$/.test(after)) {
        return null;
      }
      // `app['get']()`: the name cannot be replaced as text.
      if (losesComment || (call.callee as TSESTree.MemberExpression).computed) {
        return null;
      }
      return [range, text];
    }

    function toShorthand(
      call: TSESTree.CallExpression,
      options: TSESTree.ObjectExpression,
      url: TSESTree.Node,
      dropped: Array<TSESTree.Node | undefined>,
    ): [Range, string] | null {
      if (options.properties.some(({ type }) => type === 'SpreadElement')) {
        return null;
      }
      const handler = propertyOf(options, 'handler');
      if (!handler) {
        return null;
      }
      const others = options.properties.filter((it) => it !== handler && !dropped.includes(it));
      const { value } = handler;
      if (
        handler.kind !== 'init' ||
        // Hapi's `handler: { file }`
        value.type === 'ObjectExpression' ||
        (handler.method && (value as TSESTree.FunctionExpression).generator)
      ) {
        return null;
      }
      const prefix =
        handler.method && value.type === 'FunctionExpression'
          ? `${value.async ? 'async ' : ''}function `
          : '';
      const text = [
        textOf(url),
        ...(others.length > 0 ? [`{ ${others.map((it) => textOf(it)).join(', ')} }`] : []),
        prefix + textOf(value),
      ].join(', ');
      return argumentsFix(call, [url, value, ...others], text);
    }

    function toRoute(call: TSESTree.CallExpression, method: string): [Range, string] | null {
      const [url, second, third] = call.arguments as [TSESTree.Node, TSESTree.Node, TSESTree.Node?];
      const isHandler = isFunction(second);
      // `get(url, name)`: the name may hold the options or the handler.
      if (!third && !isHandler && second.type !== 'ObjectExpression') {
        return null;
      }
      const options = isHandler ? [] : [second];
      const handler = third ?? (isHandler ? second : undefined);
      const clashes = ['method', 'url', ...(handler ? ['handler'] : [])];
      if (clashes.some((name) => propertyOf(options[0], name))) {
        return null;
      }

      const parts = second.type === 'ObjectExpression' ? second.properties : options;
      const rest = parts.map((it) => (it === second ? `...${textOf(it)}` : textOf(it)));
      const route = [`method: '${method}'`, entry('url', url)];
      // Fastify lets the arguments win over the options, so a spread goes first.
      const hasSpread = rest.some((it) => it.startsWith('...'));
      const text = [
        ...(hasSpread ? [...rest, ...route] : [...route, ...rest]),
        ...(handler ? [entry('handler', handler)] : []),
      ].join(', ');
      const kept = [url, ...parts, ...(handler ? [handler] : [])];
      return argumentsFix(call, kept, `{ ${text} }`);
    }

    function checkShorthand(
      call: TSESTree.CallExpression,
      name: string | undefined,
      property: TSESTree.Node,
    ): void {
      const [first, second] = call.arguments;
      if (name === 'route' && first?.type === 'ObjectExpression') {
        const method = String(literalOf(first, 'method')).toLowerCase();
        const url = propertyOf(first, 'url') ?? propertyOf(first, 'path');
        if (!ROUTE_METHODS.has(method) || !url || !propertyOf(first, 'handler')) {
          return;
        }
        const fix = toShorthand(call, first, url.value, [propertyOf(first, 'method'), url]);
        report({
          node: property,
          messageId: 'shorthand',
          data: { method },
          fix:
            fix &&
            ((fixer): Array<Rule.Fix> => [
              fixer.replaceText(property, method),
              fixer.replaceTextRange(...fix),
            ]),
        });
      } else if (ROUTE_METHODS.has(name) && first && call.arguments.length === 2) {
        const handler = propertyOf(second, 'handler');
        if (!handler) {
          return;
        }
        const fix = toShorthand(call, second as TSESTree.ObjectExpression, first, []);
        report({
          node: handler.key,
          messageId: 'handlerLast',
          fix: fix && ((fixer): Rule.Fix => fixer.replaceTextRange(...fix)),
        });
      }
    }

    function checkRoute(
      call: TSESTree.CallExpression,
      name: string | undefined,
      property: TSESTree.Node,
    ): void {
      // `all()` covers every method the server supports, which `route()` cannot say.
      if (!name || name === 'route' || name === 'all' || !tracker.routeOptionsOf(call)) {
        return;
      }
      if (call.arguments.some(({ type }) => type === 'SpreadElement')) {
        return;
      }
      // `get(url, middleware, handler)` is Express.
      if (call.arguments.length > 2 && isFunction(call.arguments[1])) {
        return;
      }
      const method = name.toUpperCase();
      const fix = toRoute(call, method);
      report({
        node: property,
        messageId: 'route',
        data: { method },
        fix:
          fix &&
          ((fixer): Array<Rule.Fix> => [
            fixer.replaceText(property, 'route'),
            fixer.replaceTextRange(...fix),
          ]),
      });
    }

    const check = style === 'route' ? checkRoute : checkShorthand;
    return {
      CallExpression(call: TSESTree.CallExpression): void {
        check(call, tracker.methodOf(call), (call.callee as TSESTree.MemberExpression).property);
      },
    };
  },
});
