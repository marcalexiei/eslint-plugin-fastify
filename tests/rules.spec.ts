import tsParser from '@typescript-eslint/parser';
import { RuleTester as EslintRuleTester } from 'eslint';
import type { Rule } from 'eslint';
import { RuleTester as OxlintRuleTester } from 'oxlint/plugins-dev';
import { describe, expect, it } from 'vitest';

import plugin from '../src/index.ts';

interface Cases {
  options?: Array<string | Record<string, Array<string>>>;
  valid: Array<string>;
  /** Code, messageId, and the code after the fix or suggestion, when there is one. */
  invalid: Array<[code: string, messageId: string, output?: string]>;
}

type Tests = Parameters<EslintRuleTester['run']>[2];

const APP = `import fastify from 'fastify'; const app = fastify();`;

const DENY = `if (!request.user) return reply.code(401).send();`;

const CASES: Record<string, Cases> = {
  // Also the tests of what counts as Fastify: `register(async (a, b, c) => {})` is reported only on an instance.
  'require-return-reply': {
    valid: [
      `${APP} app.get('/', { websocket: true }, async (socket, request) => { request.send('x'); socket.send('x') })`,
      `${APP} app.get('/', async (request, reply) => { stream.on('error', (error) => { reply.send(error) }); return reply.send(stream) })`,
      `${APP} app.addHook('onRequest', async (request, reply) => { request.timer = setTimeout(() => { reply.code(504).send() }, 1000) })`,
      `${APP} app.decorate('publish', async (channel, socket) => { socket.send('x') })`,
      `${APP} app.decorate('authenticate', async (request, reply) => { try { await request.jwtVerify() } catch (error) { return reply.send(error) } })`,
      `${APP} app.get('/', async (request, reply) => { start(); return reply; function start() { stream.on('end', () => { reply.send('x') }) } })`,
      `${APP} app.get('/', async (request, reply) => { void reply.send('x'); return reply })`,
      `${APP} app.get('/', async (request, reply) => { on(end); return reply; function end() { reply.send() } })`,
      `${APP} app.get('/', async (request, reply) => { return reply.code(200).send('x') })`,
      `${APP} app.get('/', async (request, reply) => { await reply.send('x') })`,
      `${APP} app.get('/', async (request, reply) => reply.send('x'))`,
      `${APP} app.get('/', async (request, reply) => { reply.send('x'); return reply })`,
      `${APP} app.get('/', async (request, reply) => { setTimeout(() => { reply.send('x') }); await reply })`,
      `${APP} app.get('/', async (request, reply) => { if (a) { reply.send('x') } else { reply.send('y') } return reply })`,
      `${APP} app.get('/', async (request, reply) => { reply.code(201); return 'x' })`,
      `${APP} app.get('/', async (request, reply) => { reply.hijack(); reply.raw.end('x') })`,
      `${APP} app.get('/', (request, reply) => { reply.send('x') })`,
      `${APP} app.get('/', async (request, reply) => { reply.send('x'); return await reply })`,
      `${APP} app.get('/', async (request, reply) => { setTimeout(() => { reply.send('x'); return }); return reply })`,
      `${APP} app.get('/', async (request, reply) => new Promise((resolve, reject) => { reply.send(stream).then(resolve, reject) }))`,
      `router.get('/', async (request, reply) => { reply.send('x') })`,
    ],
    invalid: [
      [
        `${APP} app.get('/', async (request, reply) => { try { reply.send(1) } finally { close() } })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { try { await reply.send(1) } finally { close() } })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { for (const x of xs) { if (x.bad) { reply.code(400).send() } } return reply.send(xs) })`,
        'missing',
      ],
      [
        `${APP} app.get('/', async (request, reply) => { for (const x of xs) { if (x.bad) { reply.code(400).send(); return } } return reply.send(xs) })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { for (const x of xs) { if (x.bad) { await reply.code(400).send(); return } } return reply.send(xs) })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { for (const x of xs) { if (x.bad) { reply.send(x) } } })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { for (const x of xs) { if (x.bad) { await reply.send(x) } } })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { if (!user) { (reply.code(404).send()) } return reply.send(user) })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { if (!user) { return (reply.code(404).send()) } return reply.send(user) })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { if (!user) { void\n reply.code(404).send() } return reply.send(user) })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { if (!user) { return reply.code(404).send() } return reply.send(user) })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { if (!user) { reply.code(404).send() } return reply.send(user) })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { if (!user) { return reply.code(404).send() } return reply.send(user) })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { if (!user) void reply.send(1); return user })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { if (!user) return reply.send(1); return user })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { if (!user) { reply.send(1); log() } return reply.send(user) })`,
        'missing',
      ],
      [
        `${APP} app.get('/', async (request, reply) => { if (!user) { reply.send(1) } log() })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { if (!user) { await reply.send(1) } log() })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { const stream = open(); reply.send(stream); await sleep(50); stream.push(null) })`,
        'missing',
      ],
      [
        `${APP} app.decorate('authenticate', async (request, reply) => { try { await request.jwtVerify() } catch (error) { reply.send(error) } })`,
        'missing',
        `${APP} app.decorate('authenticate', async (request, reply) => { try { await request.jwtVerify() } catch (error) { await reply.send(error) } })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { void (reply.send(1)) })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { await (reply.send(1)) })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { void /* why */ reply.send(1) })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { await /* why */ reply.send(1) })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { void reply.code(200).send('x') })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { await reply.code(200).send('x') })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { reply.setCookie('a', 'b', { path: '/' }).send('x') })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { await reply.setCookie('a', 'b', { path: '/' }).send('x') })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { if (a) return reply.send(1); on(() => { reply.send(2) }) })`,
        'missing',
      ],
      [
        `${APP} app.get('/', async (request, reply) => { reply.code(200).send('x') })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { await reply.code(200).send('x') })`,
      ],
      [
        `${APP} app.addHook('preHandler', async (request, reply) => { if (!request.user) { reply.code(401).send(); return } })`,
        'missing',
        `${APP} app.addHook('preHandler', async (request, reply) => { if (!request.user) { await reply.code(401).send(); return } })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { if (reply.sent) { return reply } reply.redirect('/x') })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { if (reply.sent) { return reply } await reply.redirect('/x') })`,
      ],
      [
        `${APP} app.setErrorHandler(async (error, request, reply) => { reply.send(error) })`,
        'missing',
        `${APP} app.setErrorHandler(async (error, request, reply) => { await reply.send(error) })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { if (!request.user) { reply.code(401).send(); return } return reply.send('x') })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { if (!request.user) { await reply.code(401).send(); return } return reply.send('x') })`,
      ],
      [
        `${APP} app.addHook('onRequest', async (request, reply) => { reply.unauthorized() })`,
        'missing',
        `${APP} app.addHook('onRequest', async (request, reply) => { await reply.unauthorized() })`,
      ],
      [
        `${APP} app.get('/', async (request, reply) => { if (!request.user) { reply.code(401).send(); return } reply.hijack(); reply.raw.end('x') })`,
        'missing',
        `${APP} app.get('/', async (request, reply) => { if (!request.user) { await reply.code(401).send(); return } reply.hijack(); reply.raw.end('x') })`,
      ],
      [
        `${APP} app.trace('/', async (request, reply) => { setTimeout(() => { reply.send('x') }) })`,
        'missing',
      ],
    ],
  },
  'require-hook-completion': {
    valid: [
      `${APP} app.addHook('onRequest', function (request, reply) { auth.apply(this, arguments) })`,
      `${APP} app.addHook('onRequest', (request, reply, done) => { done() })`,
      `${APP} app.addHook('onRequest', (request, reply, done) => { verify(request, done) })`,
      `${APP} app.addHook('onRequest', async (request, reply) => {})`,
      `${APP} app.addHook('onRequest', (request, reply) => { return verify(request) })`,
      `${APP} app.addHook('onRequest', (request, reply) => verify(request))`,
      `${APP} app.addHook('onRequest', (request, reply) => { reply.code(401).send() })`,
      `${APP} app.addHook('onRequest', (request, reply) => { verify(request, reply) })`,
      `${APP} app.addHook('onRequest', (request, { raw }) => { raw.end() })`,
      `${APP} app.addHook('onRequest', (request, { log, ...reply }) => { answer(reply) })`,
      `${APP} app.addHook('onRequest', () => { throw new Error() })`,
      `${APP} app.addHook('onReady', () => {})`,
      `${APP} app.addHook('onRequest', (request, reply) => { if (x) { reply.send() } else { reply.code(401).send() } })`,
      `${APP} app.addHook('onRequest', (request, reply) => { if (x) { reply.send() } else { throw new Error() } })`,
      `${APP} app.addHook('onRequest', (request, reply) => { if (x) { reply.send() } if (!x) { reply.callNotFound() } })`,
      `${APP} app.addHook('onRequest', (request, reply) => { if (x) return reply.send(); return verify(request) })`,
      `${APP} app.addHook('onRequest', (request, reply) => { if (answer(reply)) { reply.header('a', 'b') } })`,
      `${APP} app.addHook('onRequest', (request, reply) => { if (x) return reply.send(); reply.callNotFound() })`,
      `${APP} app.addHook('onRequest', (request, reply, done) => { if (x) return reply.send(); done() })`,
      `${APP} app.addHook('onClose', (instance) => {})`,
    ],
    invalid: [
      [`${APP} app.addHook('onResponse', (request, reply) => { log(request) })`, 'hangsLate'],
      [
        `${APP} app.addHook('onResponse', (request, { statusCode }) => { count(statusCode) })`,
        'hangsLate',
      ],
      [`${APP} app.addHook('onRequest', (request, { log }) => { log.info('hi') })`, 'hangs'],
      [`${APP} app.addHook('onRequest', (request, reply) => { request.start = 1 })`, 'hangs'],
      [
        `${APP} app.addHook('onRequest', (request, reply, done) => { reply.header('a', 'b') })`,
        'hangs',
      ],
      [`${APP} app.addHook('onSend', () => { list.map((x) => { return x }) })`, 'hangsLate'],
      [
        `${APP} app.addHook('onRequest', (request, reply) => { if (x) { reply.code(401).send() } })`,
        'sometimes',
      ],
      [
        `${APP} app.addHook('onRequest', (request, reply) => { if (x) return reply.code(401).send() })`,
        'sometimes',
      ],
      [
        `${APP} app.addHook('onRequest', (request, reply) => { if (x) { reply.send() } else { log(request) } })`,
        'sometimes',
      ],
      [
        `${APP} app.addHook('onRequest', (request, reply) => { if (x) { if (y) reply.send() } else { reply.send() } })`,
        'sometimes',
      ],
      [`${APP} app.addHook('onSend', (request, reply, done) => { done() })`, 'fourth'],
      [`${APP} app.addHook('onSend', (request, reply, payload) => { log(payload) })`, 'hangsLate'],
      [`${APP} app.get('/', { preHandler(request) { request.a = 1 } }, handler)`, 'hangs'],
    ],
  },
  'no-unsent-reply': {
    valid: [
      `${APP} app.get('/', async (request, reply) => { const created = reply.code(201); created.send('x'); return reply })`,
      `${APP} app.get('/', async (request, reply) => { fail(reply.code(400), 'x'); return reply })`,
      `${APP} app.get('/', async (request, reply) => reply.code(200).send('x'))`,
      `${APP} app.get('/', async (request, reply) => { fs.readFile('x', (e, x) => { reply.send(x) }); await reply.status(200) })`,
      `${APP} app.get('/', async (request, reply) => { reply.send('x'); return reply })`,
      `${APP} app.get('/', async (request, reply) => { render(reply); return reply })`,
      `${APP} app.get('/', async (request, reply) => { reply.raw.end('x'); return reply })`,
      `${APP} app.get('/', async (request, reply) => { on(end); return reply; function end() { reply.send() } })`,
      `${APP} app.get('/', async (request, reply) => reply.render('x'))`,
      `${APP} app.get('/', async (request, reply) => { return reply.getHeader('x') })`,
      `${APP} app.get('/', async (request, reply) => reply.hasHeader('x'))`,
      `${APP} app.get('/', async (request, reply) => reply.vary('x'))`,
      `${APP} app.get('/', async (request, reply) => { return reply.statusCode })`,
      `${APP} app.get('/', async (request, reply) => { reply.code(201); return 'x' })`,
    ],
    invalid: [
      [
        `${APP} app.get('/', async (request, reply) => { try { return reply.send(await list()) } catch { return reply.code(500) } })`,
        'hangs',
      ],
      [`${APP} app.get('/', async (request, reply) => reply.clearCookie('a'))`, 'hangs'],
      [`${APP} app.get('/', async (request, reply) => reply.code(204))`, 'hangs'],
      [`${APP} app.get('/', (request, reply) => { return reply.code(204) })`, 'hangs'],
      [
        `${APP} app.get('/', async (request, reply) => { await reply.status(400); return { error } })`,
        'hangs',
      ],
      [`${APP} app.get('/', async (request, reply) => { reply.code(204); return reply })`, 'hangs'],
    ],
  },
};

const OPTION_CASES: Record<string, Cases> = {};

const TYPES = `import type { FastifyReply, FastifyRequest, HookHandlerDoneFunction, RouteHandler, RouteHandlerMethod, RouteOptions } from 'fastify';`;

const TS_CASES: Record<string, Cases> = {
  'require-return-reply': {
    valid: [
      `import type { RouteHandler } from 'hono'; const get: RouteHandler = async (request, reply) => { reply.send() }`,
      `import type { RouteOptions } from '@hapi/hapi'; const route: RouteOptions = { handler: async (request, reply) => { reply.send() } }`,
      `${TYPES} const plugins: Array<Plugin> = [async (request, reply) => { reply.send() }]`,
      `${TYPES} import { Res } from '@nestjs/common'; class Users { async get(request: FastifyRequest, @Res() reply: FastifyReply) { reply.send() } }`,
      `${TYPES} async function send(request: FastifyRequest, reply: FastifyReply, status: number) { reply.send() }`,
      `${TYPES} async function check(request: FastifyRequest, reply: FastifyReply) { if (x) { reply.code(401).send(); return false } return true }`,
      `${TYPES} async function send(request: FastifyRequest, reply: FastifyReply, a: string, b: string) { reply.send() }`,
    ],
    invalid: [
      [
        `${TYPES} const get: RouteHandlerMethod = async (request, reply) => { reply.send() }`,
        'missing',
        `${TYPES} const get: RouteHandlerMethod = async (request, reply) => { await reply.send() }`,
      ],
      [
        `${TYPES} class Users { get: RouteHandler<Route> = async (request, reply) => { reply.send() } }`,
        'missing',
        `${TYPES} class Users { get: RouteHandler<Route> = async (request, reply) => { await reply.send() } }`,
      ],
      [
        `${TYPES} class Users { async get(request: FastifyRequest<Route>, reply: FastifyReply) { reply.send() } }`,
        'missing',
        `${TYPES} class Users { async get(request: FastifyRequest<Route>, reply: FastifyReply) { await reply.send() } }`,
      ],
      [
        `import type fastify from 'fastify'; const auth: fastify.preHandlerAsyncHookHandler = async (request, reply) => { reply.send() }`,
        'missing',
        `import type fastify from 'fastify'; const auth: fastify.preHandlerAsyncHookHandler = async (request, reply) => { await reply.send() }`,
      ],
      [
        `${TYPES} const route: RouteOptions = { method: 'GET', url: '/', handler: async (request, reply) => { reply.send() } }`,
        'missing',
        `${TYPES} const route: RouteOptions = { method: 'GET', url: '/', handler: async (request, reply) => { await reply.send() } }`,
      ],
      [
        `${TYPES} const routes: RouteOptions[] = [{ method: 'GET', url: '/', handler: async (request, reply) => { reply.send() } }]`,
        'missing',
        `${TYPES} const routes: RouteOptions[] = [{ method: 'GET', url: '/', handler: async (request, reply) => { await reply.send() } }]`,
      ],
      [
        `${TYPES} const routes: Array<RouteOptions> = [{ method: 'GET', url: '/', handler: async (request, reply) => { reply.send() } }]`,
        'missing',
        `${TYPES} const routes: Array<RouteOptions> = [{ method: 'GET', url: '/', handler: async (request, reply) => { await reply.send() } }]`,
      ],
    ],
  },
  'no-unsent-reply': {
    // A helper: its caller sends.
    valid: [
      `${TYPES} function fail(request: FastifyRequest, reply: FastifyReply) { return reply.code(400) }`,
    ],
    invalid: [
      [
        `${TYPES} async function get(request: FastifyRequest, reply: FastifyReply) { return reply.code(204) }`,
        'hangs',
      ],
    ],
  },
  'require-hook-completion': {
    valid: [
      `${APP} app.addHook('onRequest', function (this: FastifyInstance, request, reply, done) { done() })`,
    ],
    invalid: [],
  },
};

function toTests({ options, valid, invalid }: Cases, rule: Rule.RuleModule): Tests {
  return {
    valid: valid.map((code) => ({ code, ...(options && { options }) })),
    invalid: invalid.map(([code, messageId, output]) =>
      rule.meta?.hasSuggestions && output
        ? {
            code,
            ...(options && { options }),
            errors: [
              {
                messageId,
                suggestions: [
                  {
                    messageId:
                      output.split('return').length > code.split('return').length
                        ? 'addReturn'
                        : 'addAwait',
                    output,
                  },
                ],
              },
            ],
          }
        : { code, ...(options && { options }), errors: [{ messageId }], output: output ?? null },
    ),
  };
}

for (const Tester of [EslintRuleTester, OxlintRuleTester]) {
  Object.assign(Tester, { describe, it });
}

const testers = {
  'eslint js': [new EslintRuleTester(), CASES],
  'eslint options': [new EslintRuleTester(), OPTION_CASES],
  'eslint ts': [new EslintRuleTester({ languageOptions: { parser: tsParser } }), TS_CASES],
  'oxlint js': [new OxlintRuleTester(), CASES],
  'oxlint options': [new OxlintRuleTester(), OPTION_CASES],
  'oxlint ts': [
    new OxlintRuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } }),
    TS_CASES,
  ],
} as const;

describe.each(Object.entries(testers))('%s', (_, [tester, cases]) => {
  for (const [name, ruleCases] of Object.entries(cases)) {
    const rule: Rule.RuleModule = plugin.rules[name as keyof typeof plugin.rules];
    tester.run(name, rule as never, toTests(ruleCases, rule) as never);
  }
});

describe('cases', () => {
  it('cover every rule', () => {
    expect(Object.keys(CASES).toSorted()).toStrictEqual(Object.keys(plugin.rules).toSorted());
  });
});
