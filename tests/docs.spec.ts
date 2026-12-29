import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';

import plugin from '../src/index.ts';

const root = path.join(import.meta.dirname, '..');
const docs = path.join(root, 'docs/rules');
const recommended = Object.keys(plugin.configs.recommended.rules);

const FASTIFY_LINK =
  /https:\/\/fastify\.dev\/docs\/latest\/(?<page>[\w/-]+?)\/#(?<section>[\w-]+)/g;

/** The ids of a page on fastify.dev: its headings, and the anchors in the text. */
function sectionsOf(page: string): Array<string> {
  const text = readFileSync(path.join(root, `node_modules/fastify/docs/${page}.md`), 'utf8');
  return [...text.matchAll(/^#+ (?<heading>.+)$|<a id="(?<id>[^"]+)"/gm)].map(
    ({ groups }) =>
      groups?.id ??
      (groups?.heading ?? '')
        .toLowerCase()
        .replaceAll(/[^\w\s-]/g, '')
        .replaceAll(/\s/g, '-'),
  );
}

function fastifyLinksOf(text: string): Array<string> {
  return [...text.matchAll(FASTIFY_LINK)].map(({ groups }) => `${groups?.page}#${groups?.section}`);
}

function isBroken(link: string): boolean {
  const [page = '', section = ''] = link.split('#');
  return !sectionsOf(page).includes(section);
}

function examplesOf(page: string, title: string): Array<string> {
  const section = page.split(/^## /m).find((text) => text.startsWith(`${title}\n`)) ?? '';
  return [...section.matchAll(/```js\n(?<code>.*?)```/gs)].map(({ groups }) => groups?.code ?? '');
}

function lint(code: string, rules: Array<string>): Array<string | null> {
  const severities = Object.fromEntries(rules.map((rule) => [rule, 'error'] as const));
  const config = { plugins: { fastify: plugin }, rules: severities };
  return new Linter().verify(code, config).map(({ ruleId, message }) => ruleId ?? message);
}

describe('docs', () => {
  it('have a page for every rule', () => {
    expect(readdirSync(docs).toSorted()).toStrictEqual(
      Object.keys(plugin.rules)
        .map((name) => `${name}.md`)
        .toSorted(),
    );
  });

  it('link to sections that exist in the Fastify docs', () => {
    const pages = [...readdirSync(docs).map((name) => `docs/rules/${name}`), 'README.md'];
    const text = pages.map((page) => readFileSync(path.join(root, page), 'utf8')).join('\n');
    const links = fastifyLinksOf(text);

    expect(links).not.toHaveLength(0);
    expect(links.filter((link) => isBroken(link))).toStrictEqual([]);
  });

  it.each(Object.keys(plugin.rules))('have true examples for %s', (name) => {
    const rule = `fastify/${name}`;
    const page = readFileSync(path.join(docs, `${name}.md`), 'utf8');
    const wrong = examplesOf(page, 'Wrong');
    const right = examplesOf(page, 'Right');

    expect(wrong).not.toHaveLength(0);
    expect(right).not.toHaveLength(0);
    for (const code of wrong) {
      expect(lint(code, [rule])).toContain(rule);
    }
    for (const code of right) {
      expect(lint(code, [...recommended, rule])).toStrictEqual([]);
    }
  });
});
