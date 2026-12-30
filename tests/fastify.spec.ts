import { setTimeout as sleep } from 'node:timers/promises';

import createFastify from 'fastify';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';

import linter from '../src/index.ts';

/** What real Fastify does with the code each rule reports, then with the corrected code. */
type Check = () => Promise<void>;

const HANGS = 'hangs';

async function request(app: FastifyInstance): Promise<string> {
  const response = await Promise.race([app.inject('/'), sleep(200)]);
  return response ? String(response.statusCode) : HANGS;
}

/** Two async `onSend` hooks: the reply is not sent yet when the hook that called `send()` ends. */
function createSlowApp(): { app: FastifyInstance; calls: Array<string> } {
  const app = createFastify();
  const calls: Array<string> = [];
  app.addHook('onSend', async (_request, _reply, payload) => payload);
  app.addHook('onSend', async (_request, _reply, payload) => payload);
  app.get('/', async () => {
    calls.push('handler');
    return 'ok';
  });
  return { app, calls };
}

/** `/admin` behind a hook that asks for a login, unless `skips` says yes. */
function createGuarded(skips: (request: FastifyRequest) => boolean): FastifyInstance {
  const app = createFastify();
  app.addHook('onRequest', async (incoming, reply) =>
    skips(incoming) ? undefined : reply.code(401).send(),
  );
  app.get('/admin', async () => 'secret');
  return app;
}

async function statusesOf(app: FastifyInstance): Promise<Array<number>> {
  const urls = ['/admin', '/%61dmin', '/admin?/public'];
  const responses = await Promise.all(urls.map(async (url) => app.inject(url)));
  return responses.map(({ statusCode }) => statusCode);
}

async function findUser(): Promise<object> {
  return { id: 1, passwordHash: 'x' };
}

const CHECKS: Record<string, Check> = {
  'no-empty-response-schema': async () => {
    const app = createFastify();
    const user = { type: 'object' };
    app.get('/', { schema: { response: { 200: user } } }, async () => ({ id: 1 }));
    app.get(
      '/right',
      { schema: { response: { 200: { ...user, properties: { id: { type: 'integer' } } } } } },
      async () => ({ id: 1 }),
    );
    const [wrong, right] = [await app.inject('/'), await app.inject('/right')];
    expect([wrong.body, right.body]).toStrictEqual(['{}', '{"id":1}']);
  },

  'require-body-schema': async () => {
    const app = createFastify();
    const body = { type: 'object', required: ['name'], properties: { name: { type: 'string' } } };
    app.post('/', { schema: { body: {} } }, async () => 1);
    app.post('/right', { schema: { body } }, async () => 1);
    const payload = { other: 1 };
    const wrong = await app.inject({ method: 'POST', url: '/', payload });
    const right = await app.inject({ method: 'POST', url: '/right', payload });
    expect([wrong.statusCode, right.statusCode]).toStrictEqual([200, 400]);
  },

  'require-response-schema': async () => {
    const app = createFastify();
    const user = { type: 'object', properties: { id: { type: 'integer' } } };
    app.get('/', { schema: { response: {} } }, findUser);
    app.get('/right', { schema: { response: { 200: user } } }, findUser);
    const [wrong, right] = [await app.inject('/'), await app.inject('/right')];
    expect([wrong.body, right.body]).toStrictEqual(['{"id":1,"passwordHash":"x"}', '{"id":1}']);
  },

  'no-mix-async-callback': async () => {
    const app = createFastify();
    expect(() => {
      app.addHook('onRequest', (async (_request: unknown, _reply: unknown, done: () => void) => {
        done();
      }) as never);
    }).toThrow(expect.objectContaining({ code: 'FST_ERR_HOOK_INVALID_ASYNC_HANDLER' }));
  },

  'no-request-url-guard': async () => {
    const byPrefix = createGuarded(({ url }) => !url.startsWith('/admin'));
    await expect(statusesOf(byPrefix)).resolves.toStrictEqual([401, 200, 401]);

    const byPart = createGuarded(({ url }) => url.includes('/public'));
    await expect(statusesOf(byPart)).resolves.toStrictEqual([401, 401, 200]);

    const byRoute = createGuarded(({ routeOptions }) => routeOptions.url !== '/admin');
    await expect(statusesOf(byRoute)).resolves.toStrictEqual([401, 401, 401]);
  },

  'no-unsent-reply': async () => {
    const wrong = createFastify();
    wrong.get('/', async (_request, reply) => reply.code(204));
    await expect(request(wrong)).resolves.toBe(HANGS);

    const right = createFastify();
    right.get('/', async (_request, reply) => reply.code(204).send());
    await expect(request(right)).resolves.toBe('204');
  },

  'no-uppercase-header': async () => {
    const app = createFastify();
    app.get('/', async ({ headers }) => [headers['X-Api-Key'] ?? null, headers['x-api-key']]);
    const response = await app.inject({ url: '/', headers: { 'X-Api-Key': 'key' } });
    expect(response.json()).toStrictEqual([null, 'key']);
  },

  'require-hook-completion': async () => {
    const wrong = createFastify();
    wrong.addHook('onRequest', () => {});
    wrong.get('/', async () => 'ok');
    await expect(request(wrong)).resolves.toBe(HANGS);

    const sometimes = createFastify();
    sometimes.addHook('onRequest', (incoming, reply) => {
      if (incoming.headers.authorization) {
        reply.code(401).send();
      }
    });
    sometimes.get('/', async () => 'ok');
    await expect(request(sometimes)).resolves.toBe(HANGS);

    const right = createFastify();
    right.addHook('onRequest', (_request, _reply, done) => {
      done();
    });
    right.get('/', async () => 'ok');
    await expect(request(right)).resolves.toBe('200');
  },

  'require-return-reply': async () => {
    const wrong = createSlowApp();
    wrong.app.addHook('preHandler', async (_request, reply) => {
      reply.code(401).send();
    });
    await expect(request(wrong.app)).resolves.toBe('401');
    expect(wrong.calls).toStrictEqual(['handler']);

    const right = createSlowApp();
    right.app.addHook('preHandler', async (_request, reply) => reply.code(401).send());
    await expect(request(right.app)).resolves.toBe('401');
    expect(right.calls).toStrictEqual([]);
  },
};

/** Fastify behaves the same without these. */
const STYLE = ['consistent-names', 'require-route-schema', 'route-style'];

describe('fastify', () => {
  it.each(Object.entries(CHECKS))('%s', async (_name, check) => {
    expect.hasAssertions();
    await check();
  });

  it('is run for every rule', () => {
    expect([...Object.keys(CHECKS), ...STYLE].toSorted()).toStrictEqual(
      Object.keys(linter.rules).toSorted(),
    );
  });
});
