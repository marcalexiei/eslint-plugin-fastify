import type { TSESTree } from '@typescript-eslint/types';
import type { Rule, Scope } from 'eslint';

import { getTracker } from './tracker.ts';
import type { Tracker } from './tracker.ts';
import type { RuleModule } from './types.ts';

/** The ESLint API with typescript-eslint nodes, limited to what Oxlint supports too. */
export interface SourceCode {
  ast: TSESTree.Program;
  text: string;
  getText: (node: TSESTree.Node) => string;
  getScope: (node: TSESTree.Node) => Scope.Scope;
  getDeclaredVariables: (node: TSESTree.Node) => Array<Scope.Variable>;
  getCommentsInside: (node: TSESTree.Node) => Array<TSESTree.Comment>;
}

export type Fix = (fixer: {
  replaceText: (node: TSESTree.Node, text: string) => Rule.Fix;
  replaceTextRange: (range: [number, number], text: string) => Rule.Fix;
}) => Rule.Fix | Array<Rule.Fix>;

interface Report {
  node: TSESTree.Node;
  messageId: string;
  data?: Record<string, string>;
  fix?: Fix | null;
  suggest?: Array<{ messageId: string; fix: Fix }>;
}

interface Context {
  sourceCode: SourceCode;
  tracker: Tracker;
  options: Array<unknown>;
  report: (report: Report) => void;
}

interface Definition {
  name: string;
  description: string;
  /** Whether it may miss Fastify code, or take other code for it. */
  heuristics: boolean;
  type?: 'problem' | 'suggestion';
  messages: Record<string, string>;
  fixable?: 'code';
  hasSuggestions?: boolean;
  schema?: Array<object>;
  create: (context: Context) => Record<string, (node: never) => void>;
}

export function defineRule({
  name,
  description,
  heuristics,
  type = 'problem',
  schema = [],
  create,
  ...meta
}: Definition): RuleModule {
  return {
    meta: {
      ...meta,
      type,
      schema,
      docs: {
        description,
        heuristics,
        url: `https://github.com/marcalexiei/eslint-plugin-fastify/blob/main/docs/rules/${name}.md`,
      },
    },
    create(linterContext): Record<string, never> {
      const context = linterContext as Rule.RuleContext;
      // The API of Oxlint is smaller, so the types of ESLint are only used here.
      const sourceCode = context.sourceCode as unknown as SourceCode;
      const tracker = getTracker(sourceCode, context.settings);
      if (!tracker) {
        return {};
      }
      return create({
        sourceCode,
        tracker,
        options: context.options,
        report: (report) => {
          context.report(report);
        },
      }) as Record<string, never>;
    },
  };
}
