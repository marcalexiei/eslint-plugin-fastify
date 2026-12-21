import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';

import plugin from '../src/index.ts';

const CODE = `export function setup(server) { server.register(async (a, b, c) => {}) }`;

function countReports(instanceNames?: string | Array<string>): number {
  return new Linter().verify(CODE, {
    plugins: { fastify: plugin },
    settings: { fastify: { instanceNames } },
    rules: { 'fastify/no-mix-async-callback': 'error' },
  }).length;
}

describe('instanceNames', () => {
  it('adds names, also when the same code was checked without them', () => {
    expect([countReports(), countReports(['server']), countReports()]).toStrictEqual([0, 1, 0]);
  });

  it('accepts a single name', () => {
    expect(countReports('server')).toBe(1);
  });
});
