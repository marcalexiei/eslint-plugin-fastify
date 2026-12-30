/** The published types. They fit ESLint and Oxlint without importing either, as only one may be installed. */
export interface RuleModule {
  meta: {
    type: 'problem' | 'suggestion';
    docs: { description: string; url: string; heuristics: boolean };
    messages: Record<string, string>;
    schema: Array<object>;
    fixable?: 'code';
    hasSuggestions?: boolean;
  };
  /** `never` fits the listeners of both. */
  create: (context: object) => Record<string, never>;
}

type Rules = Record<`fastify/${string}`, 'error'>;

export interface EslintConfig<Plugin> {
  name: string;
  plugins: { fastify: Plugin };
  rules: Rules;
}

export interface OxlintConfig {
  plugins: [];
  jsPlugins: Array<string>;
  rules: Rules;
}
