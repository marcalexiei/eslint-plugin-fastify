import { describe, expect, it } from 'vitest';

import { createResolver } from '../src/resolver.ts';

/** Two circles: one leads to a yes, the other nowhere. */
const DEPENDENCIES: Record<string, Array<string>> = {
  first: ['second'],
  second: ['first', 'source'],
  lost: ['found'],
  found: ['lost'],
};

function createAsk(): (name: string) => boolean {
  const resolve = createResolver();
  return function ask(name: string): boolean {
    return (
      name === 'source' || resolve(name, () => !!DEPENDENCIES[name]?.some((next) => ask(next)))
    );
  };
}

describe('resolver', () => {
  it.each([
    [['first', 'second', 'lost', 'found']],
    [['found', 'lost', 'second', 'first']],
    [['second', 'found', 'first', 'lost']],
  ])('gives the same answers when asked for %s', (order) => {
    expect(order.filter(createAsk()).toSorted()).toStrictEqual(['first', 'second']);
  });
});
