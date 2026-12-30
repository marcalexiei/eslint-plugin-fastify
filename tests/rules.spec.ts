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
  'no-mix-async-callback': {
    valid: [
      `export default async function getLobby(fastify, id, expand = false) {}`,
      `export default async function getUser(fastify, id, withRoles) {}`,
      `${APP} app.addHook('onRequest', async (request, reply) => {})`,
      `${APP} app.addHook('onRequest', (request, reply, done) => { done() })`,
      `${APP} app.addHook('onSend', async (request, reply, payload) => payload)`,
      `${APP} app.register(async (instance, options) => {})`,
      `${APP} app.addHook('onRequest', async (...args) => {})`,
      // Not Fastify
      `const app = create(); app.register(async (a, b, c) => {})`,
      `courses.register(async (a, b, c) => {})`,
      `${APP} function f(app) { app.register(async (a, b, c) => {}) }`,
      `import fastify from 'fastify'; let app = fastify(); app = create(); app.register(async (a, b, c) => {})`,
      `class Server { start(x) { this.app = create(x); this.app.register(async (a, b, c) => {}) } }`,
      `this.app.register(async (a, b, c) => {})`,
      `function setup(x) { x.register(async (a, b, c) => {}) } setup(create())`,
      `const app = create(); app.use(x).start().get('/', { schema }, handler); app.register(async (a, b, c) => {})`,
      `const app = create(); app.get('/', (req, res) => {}); app.register(async (a, b, c) => {})`,
      `const app = create(); app.setErrorHandler((error) => {}); app.get('/', { params }); app.register(async (a, b, c) => {})`,
      `import mercurius from 'mercurius'; ${APP} await app.register(mercurius, { schema }); app.graphql.addHook('preValidation', async (schema, document, context) => {})`,
      `server.graphql.addHook('preValidation', async (schema, document, context) => {})`,
      `const x = create(); x.put('/jobs', { handler: 'email' }); x.post('/jobs', { onError: 'retry' }, { timeout: 1 }); x.register(async (a, b, c) => {})`,
      `const x = create(); x.route({ method: 'GET', url: '/', response: 200 }); x.register(async (a, b, c) => {})`,
      `const x = create(); x.get('/', { schema }, (request, ctx) => {}); x.register(async (a, b, c) => {})`,
      // Self-references must not hang the linter, also in code that throws
      `class Search { clear(key) { this.x = this.x.delete(key); this.x.register(async (a, b, c) => {}) } }`,
      `class Pair { swap() { this.x = this.y; this.y = this.x; this.x.register(async (a, b, c) => {}) } }`,
      `this.x = this.x.use(y); this.x.register(async (a, b, c) => {})`,
      `const a = a.foo(); a.register(async (b, c, d) => {})`,
      `async function p(f, o, done) { f.register(p) }`,
      `var a = a.b; a(async () => {})`,
      `var a = b.x; var b = a.y; a(async () => {})`,
      `export default async function plugin(a, b, c) {}`,
      `import express from 'express'; function build() { const app = express(); return app } build().register(async (a, b, c) => {})`,
      `${APP} function build() { return app.server } build().register(async (a, b, c) => {})`,
      `${APP} function build() { app.get('/', handler) } build().register(async (a, b, c) => {})`,
      `function setup(build) { build().register(async (a, b, c) => {}) } setup(() => fastify())`,
      `function a() { return b() } function b() { return a() } a().register(async (c, d, e) => {})`,
      `import express from 'express'; const create = express; const app = create(); app.register(async (a, b, c) => {})`,
    ],
    invalid: [
      [
        `const { default: create } = await import('fastify'); create().register(async (a, b, c) => {})`,
        'mixed',
      ],
      [`(await import('fastify')).default().register(async (a, b, c) => {})`, 'mixed'],
      [
        `const Fastify = require('fastify'); const fastify = new Fastify(); fastify.addHook('onReady', async (done) => {})`,
        'mixed',
      ],
      [
        `import Fastify from 'fastify'; const app = new Fastify(); app.addHook('onReady', async (done) => {})`,
        'mixed',
      ],
      [`const { fastify } = new Server(); fastify.addHook('onReady', async (done) => {})`, 'mixed'],
      [
        `const Fastify = require('..'); const fastify = new Fastify(); fastify.addHook('onReady', async (done) => {})`,
        'mixed',
      ],
      [`${APP} app.addHook('onRequest', async (request, reply, done) => {})`, 'mixed'],
      [`${APP} app.addHook('onSend', async (request, reply, payload, done) => {})`, 'mixed'],
      [`${APP} app.addHook('onReady', async (done) => {})`, 'mixed'],
      [`${APP} app.addHook('onClose', async (instance, done) => {})`, 'mixed'],
      [`${APP} app.register(async (instance, options, done) => {})`, 'mixed'],
      [`${APP} app.get('/', { preHandler: async (request, reply, done) => {} }, handler)`, 'mixed'],
      [
        `${APP} app.route({ method: 'GET', url: '/', onRequest: [async (request, reply, done) => {}], handler })`,
        'mixed',
      ],
      [
        `${APP} const auth = async (request, reply, done) => {}; app.addHook('preHandler', auth)`,
        'mixed',
      ],
      [
        `${APP} async function auth(request, reply, done) {} const options = { preHandler: [auth] }; app.get('/', options, handler)`,
        'mixed',
      ],
      [`${APP} app.register((child) => { child.addHook('onReady', async (done) => {}) })`, 'mixed'],
      [
        `const app = require('fastify')({ logger: true }); app.addHook('onReady', async (done) => {})`,
        'mixed',
      ],
      [
        `import { fastify as create } from 'fastify'; create().withTypeProvider().addHook('onReady', async (done) => {})`,
        'mixed',
      ],
      [
        `import fp from 'fastify-plugin'; export default fp(async (app, options, done) => {})`,
        'mixed',
      ],
      [`export default async function (fastify, options, done) {}`, 'mixed'],
      [`export default async function plugin(fastify, options, done) {}`, 'mixed'],
      [
        `import { fastify } from './app.js'; fastify.addHook('onReady', async (done) => {})`,
        'mixed',
      ],
      [`module.exports = async (fastify, options, done) => {}`, 'mixed'],
      [
        `${APP} class Server { x = app; start() { this.x = this.x.register(cors); this.x.register(async (a, b, c) => {}) } }`,
        'mixed',
      ],
      [
        `import fastify from 'fastify'; let x = fastify(); x = await x.register(cors); x.register(async (a, b, c) => {})`,
        'mixed',
      ],
      [
        `import fastify from 'fastify'; function all(x) { x.get('/', handler); one(x, 1) } function one(x, depth) { if (!depth) all(x); x.register(async (a, b, c) => {}) } all(fastify())`,
        'mixed',
      ],
      [
        `import fastify from 'fastify'; function one(x, depth) { if (!depth) all(x); x.register(async (a, b, c) => {}) } function all(x) { x.get('/', handler); one(x, 1) } all(fastify())`,
        'mixed',
      ],
      [
        `import fastify from 'fastify'; const create = fastify; create().register(async (a, b, c) => {})`,
        'mixed',
      ],
      [
        `const app = build(); app.register(async (a, b, c) => {}); function build() { const x = require('fastify')(); return x }`,
        'mixed',
      ],
      [
        `import fastify from 'fastify'; const build = async () => { const x = fastify(); await x.ready(); return x }; const app = await build(); app.register(async (a, b, c) => {})`,
        'mixed',
      ],
      [
        `import fastify from 'fastify'; const build = () => fastify(); build().register(async (a, b, c) => {})`,
        'mixed',
      ],
      // Recognised by how it is used
      [`const x = create(); x.get('/', { handler }); x.register(async (a, b, c) => {})`, 'mixed'],
      [
        `const x = create(); x.addHook('onRoute', list); x.register(async (a, b, c) => {})`,
        'mixed',
      ],
      [
        `const x = create(); x.setErrorHandler((error, request, reply) => {}); x.register(async (a, b, c) => {})`,
        'mixed',
      ],
      [
        `function setup(name, x) { x.register(async (a, b, c) => {}) } ${APP} setup('a', app)`,
        'mixed',
      ],
      [
        `const x = create(); x.decorateRequest('user', null); x.register(async (a, b, c) => {})`,
        'mixed',
      ],
      [
        `const x = create(); x.route({ method: 'GET', url: '/', handler }); x.register(async (a, b, c) => {})`,
        'mixed',
      ],
      [
        `const x = create(); x.register(routes, { prefix: '/api' }); x.register(async (a, b, c) => {})`,
        'mixed',
      ],
      [
        `const x = create(); x.get('/', { schema }, show); x.register(async (a, b, c) => {})`,
        'mixed',
      ],
      [
        `const x = create(); x.get('/', async (request, reply) => {}); x.register(async (a, b, c) => {})`,
        'mixed',
      ],
      [
        `const x = create(); x.get('/', handler).post('/', async (_, rep) => {}); x.register(async (a, b, c) => {})`,
        'mixed',
      ],
      [`module.exports = async (x, options, done) => { x.addHook('onRequest', auth) }`, 'mixed'],
      [
        `context.app.get('/', async (request, reply) => {}).register(async (a, b, c) => {})`,
        'mixed',
      ],
      [
        `${APP} class Server { constructor() { this.x = app; } start() { this.x.register(async (a, b, c) => {}) } }`,
        'mixed',
      ],
      [
        `import fastify from 'fastify'; class Server { #x = fastify(); start() { this.#x.register(async (a, b, c) => {}) } }`,
        'mixed',
      ],
    ],
  },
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
  'no-uppercase-header': {
    valid: [
      `${APP} app.addHook('onRequest', async (request) => { request.headers['X-User'] = 'x' }); app.get('/', async (request) => request.headers['X-User'])`,
      `${APP} app.get('/', async (request) => request.headers['x-api-key'])`,
      `${APP} app.get('/', async (request) => request.headers[NAME])`,
      `${APP} app.get('/', async (request) => { request.headers['X-Id'] = '1' })`,
      `${APP} app.get('/', async (request, reply) => reply.getHeader('X-Id'))`,
      `${APP} app.get('/', async (request) => request.headers.hasOwnProperty('x-id'))`,
    ],
    invalid: [
      [
        `${APP} app.get('/', async (request) => { const headers = {}; headers['X-Id'] = request.headers['X-Id']; return fetch(url, { headers }) })`,
        'uppercase',
        `${APP} app.get('/', async (request) => { const headers = {}; headers['X-Id'] = request.headers['x-id']; return fetch(url, { headers }) })`,
      ],
      [
        `${APP} app.get('/', async (request) => request.headers['X-Api-Key'])`,
        'uppercase',
        `${APP} app.get('/', async (request) => request.headers['x-api-key'])`,
      ],
      [
        `${APP} app.setErrorHandler((error, request) => { log(request.headers.Authorization) })`,
        'uppercase',
        `${APP} app.setErrorHandler((error, request) => { log(request.headers.authorization) })`,
      ],
    ],
  },
  'no-empty-response-schema': {
    valid: [
      `${APP} app.get('/', { schema: { response: { 200: { type: 'object', properties: { a: { type: 'string' } } } } } }, handler)`,
      `${APP} app.get('/', { schema: { response: { 200: { type: 'object', additionalProperties: true } } } }, handler)`,
      `${APP} app.get('/', { schema: { response: { 200: { type: 'object', additionalProperties: false } } } }, handler)`,
      `${APP} app.get('/', { schema: { response: { 200: { type: 'object', properties: {} } } } }, handler)`,
      `${APP} app.get('/', { schema: { response: { 200: { type: 'object', ...user } } } }, handler)`,
      `${APP} app.get('/', { schema: { response: { 200: { type: 'object', [key]: {} } } } }, handler)`,
      `${APP} app.addSchema({ $id: 'user', ...user }); app.get('/', { schema: { response: { 200: { $ref: 'user#' } } } }, handler)`,
      `${APP} app.get('/', { schema: { response: { 200: { allOf: [{ type: 'object' }, user] } } } }, handler)`,
      `${APP} app.get('/', { schema: { response: { 200: { type: 'array', items: { type: 'string' } } } } }, handler)`,
      `${APP} app.get('/', { schema: { response: { 200: { type: ['string', 'null'] } } } }, handler)`,
      // Not a schema
      `${APP} app.get('/', { schema: { response: { 200: { type: 'string', default: { type: 'object' } } } } }, handler)`,
      `${APP} app.post('/', { schema: { body: { type: 'object' } } }, handler)`,
      `${APP} app.get('/', { schema: { response: { 200: user, ...errors } } }, handler)`,
      `${APP} app.get('/', { schema: { response } }, handler)`,
      `${APP} app.get('/', { schema }, handler)`,
      // No body
      `${APP} app.get('/', { schema: { response: { 204: { type: 'object' }, 302: { type: 'object' } } } }, handler)`,
      // Another serializer
      `${APP} app.setSerializerCompiler(compiler); app.get('/', { schema: { response: { 200: { type: 'object' } } } }, handler)`,
      `${APP} app.get('/', { serializerCompiler, schema: { response: { 200: { type: 'object' } } } }, handler)`,
      // Not Fastify
      `api.get('/', { schema: { response: { 200: { type: 'object' } } } })`,
    ],
    invalid: [
      [
        `${APP} app.get('/', { schema: { response: { 200: { type: 'object' } } } }, handler)`,
        'empty',
      ],
      [
        `${APP} app.route({ method: 'GET', url: '/', schema: { response: { '2xx': { type: 'object', description: 'A user' } } }, handler })`,
        'empty',
      ],
      [
        `${APP} app.get('/', { schema: { response: { 200: { type: ['object', 'null'], required: ['a'] } } } }, handler)`,
        'empty',
      ],
      [
        `${APP} app.get('/', { schema: { response: { 200: { type: 'object', properties: { user: { type: 'object' } } } } } }, handler)`,
        'empty',
      ],
      [
        `${APP} app.get('/', { schema: { response: { 200: { type: 'array', items: { type: 'object' } } } } }, handler)`,
        'empty',
      ],
      [
        `${APP} app.get('/', { schema: { response: { 200: { type: 'array', items: [{ type: 'string' }, { type: 'object' }] } } } }, handler)`,
        'empty',
      ],
      [
        `${APP} app.get('/', { schema: { response: { 200: { anyOf: [{ type: 'object' }, { type: 'null' }] } } } }, handler)`,
        'empty',
      ],
      [
        `${APP} app.get('/', { schema: { response: { 200: { type: 'object', additionalProperties: { type: 'object' } } } } }, handler)`,
        'empty',
      ],
      [
        `${APP} app.get('/', { schema: { response: { 200: { type: 'object', patternProperties: { '^x': { type: 'object' } } } } } }, handler)`,
        'empty',
      ],
      [
        `${APP} app.get('/', { schema: { response: { 200: { content: { 'application/json': { schema: { type: 'object' } } } } } } }, handler)`,
        'empty',
      ],
    ],
  },
  'no-request-url-guard': {
    valid: [
      ...[
        // An encoded URL is still checked
        `if (request.url === '/health') return; ${DENY}`,
        `if (request.url.startsWith('/public')) return; ${DENY}`,
        `if (PUBLIC.has(request.url)) return; ${DENY}`,
        `if (request.url.split('?')[0].includes('/public')) return; ${DENY}`,
        `if (!request.url.startsWith('/public') && !request.user) return reply.code(401).send();`,
        `if (request.url !== '/health') { ${DENY} }`,
        `const isPublic = request.url.startsWith('/public'); if (!isPublic) { ${DENY} }`,
        `if (request.url !== '/health' || isPrivate) { ${DENY} }`,
        // Knows the difference
        `const url = request.routeOptions.url ?? request.url; if (!url.startsWith('/admin')) return; ${DENY}`,
        `if (!request.routeOptions.url?.startsWith('/admin')) return; ${DENY}`,
        // No check to skip
        `if (!request.url.startsWith('/api')) return; request.log.info('api');`,
        `if (!request.url.startsWith('/api')) return; reply.header('cache-control', 'no-store');`,
        `if (request.url.startsWith('/api')) reply.header('cache-control', 'no-store');`,
        // Only chooses the answer
        `if (!request.user) { if (request.url.startsWith('/api')) return reply.code(401).send(); return reply.redirect('/login'); }`,
        `if (request.url.startsWith('/api')) { return reply.code(403).send({}); } else { return reply.code(403).send('no'); }`,
        `if (!request.url.startsWith('/api')) return reply.code(401).send('no'); ${DENY}`,
        // Depends on something else
        `if (isOpen(request.url)) return; ${DENY}`,
        `if (!isPrivate(request.url)) return; ${DENY}`,
        `if (request.method !== 'GET') return; ${DENY}`,
        `if (isTest && !request.url.startsWith('/admin')) return; ${DENY}`,
        `if (!request.url) return; ${DENY}`,
        `if (request.url.includes('?')) return; ${DENY}`,
        `if (request.headers.host.startsWith('x')) return; ${DENY}`,
        `if (request.url.split('/')[1] !== 'admin') return; ${DENY}`,
        `if (request.url[1] !== 'a') return; ${DENY}`,
        `if (!other.url.startsWith('/admin')) return; ${DENY}`,
        `if (LIST.some(isPrefix)) return; ${DENY}`,
        `if (!matches(request.url, '/admin')) return; ${DENY}`,
        `if (-request.url) return; ${DENY}`,
        `if (a ?? !request.url.startsWith('/admin')) return; ${DENY}`,
        `let url = request.url; url = decode(url); if (!url.startsWith('/admin')) return; ${DENY}`,
        `const [, first] = request.url.split('/'); if (first !== 'admin') return; ${DENY}`,
      ].map((body) => `${APP} app.addHook('onRequest', async (request, reply) => { ${body} })`),
      `${APP} app.addHook('onResponse', async (request, reply) => { if (!request.url.startsWith('/admin')) return; ${DENY} })`,
      `${APP} app.get('/*', async (request, reply) => { if (!request.url.startsWith('/admin')) return; ${DENY} })`,
      `function check(request) { if (!request.url.startsWith('/admin')) return; throw new Error('403') }`,
      `${APP} app.addHook('onRequest', async () => { if (!config.url.startsWith('/admin')) return; throw new Error('Forbidden') })`,
      `import express from 'express'; const app = express(); app.use((request, reply, next) => { if (!request.url.startsWith('/admin')) return next(); if (!request.user) return reply.status(401).end(); next() })`,
    ],
    invalid: [
      ...[
        `if (!request.url.startsWith('/admin')) return; ${DENY}`,
        `if (!request.raw.url?.startsWith('/admin')) { return; } ${DENY}`,
        `if (!request.originalUrl.startsWith('/admin')) return; ${DENY}`,
        `if (request.url !== '/admin') return; ${DENY}`,
        `if ('/admin' != request.url) return; ${DENY}`,
        `if (request.method === 'OPTIONS' || !request.url.startsWith('/admin')) return; ${DENY}`,
        `if (!request.url.startsWith('/a') && !request.url.startsWith('/b')) return; ${DENY}`,
        `if (!PRIVATE.has(request.url)) return; ${DENY}`,
        `if (!/^\\/admin/.test(request.url ?? '')) return; ${DENY}`,
        `if (!PREFIXES.some((it) => request.url.startsWith(it))) return; ${DENY}`,
        `const path = request.url.split('?')[0]; if (!path.startsWith('/admin')) return; ${DENY}`,
        `const { pathname } = config; const path = new URL(request.url, base).pathname; if (path !== '/admin') return; ${DENY}`,
        `const isAdmin = request.url.toLowerCase().startsWith('/admin'); if (!isAdmin) return; ${DENY}`,
        `if (request.url.startsWith('/admin') && !request.user) return reply.code(401).send();`,
        `if (request.url.startsWith('/admin')) { if (!request.user) throw new Error('Forbidden'); }`,
        `if (request.url.startsWith('/admin')) await request.jwtVerify();`,
        `if (request.url.startsWith('/admin')) { ${DENY} } else { request.log.info('open'); }`,
        `if (!request.url.startsWith('/admin')) { return; } else { ${DENY} }`,
        // `routeOptions` in another condition does not help
        `if (!request.url.startsWith('/admin') || request.routeOptions.config.public) return; ${DENY}`,
        `if (request.routeOptions.config.public) return; if (!request.url.startsWith('/admin')) return; ${DENY}`,
      ].map((body): [string, string] => [
        `${APP} app.addHook('onRequest', async (request, reply) => { ${body} })`,
        'encoded',
      ]),
      [
        `${APP} app.addHook('preHandler', (request, reply, done) => { if (!request.url.startsWith('/admin')) return done(); app.basicAuth(request, reply, done); })`,
        'encoded',
      ],
      ...[
        `if (request.url.includes('/public')) return; ${DENY}`,
        `if (request.url.endsWith('.css')) return; ${DENY}`,
        `if (request.url === '/health' || request.url.includes('/public')) return; ${DENY}`,
      ].map((body): [string, string] => [
        `${APP} app.addHook('onRequest', async (request, reply) => { ${body} })`,
        'query',
      ]),
    ],
  },
  'route-style': {
    valid: [
      `${APP} app.get('/', handler)`,
      `${APP} app.get('/', { schema }, handler)`,
      `${APP} app.get('/', options)`,
      `${APP} app.route({ method: ['GET', 'POST'], url: '/', handler })`,
      `${APP} app.route({ method, url: '/', handler })`,
      `${APP} app.addHttpMethod('PROPFIND'); app.route({ method: 'PROPFIND', url: '/', handler })`,
      `${APP} app.route(options)`,
    ],
    invalid: [
      [`${APP} app.route(({ method: 'GET', url: '/', handler }))`, 'shorthand'],
      [
        `${APP} app.route({ method: 'GET', url: '/', schema: { params }, handler: async (request) => 1 })`,
        'shorthand',
        `${APP} app.get('/', { schema: { params } }, async (request) => 1)`,
      ],
      [
        `${APP} app.route({ method: 'DELETE', path: url, async handler(request, reply) { return 1 } })`,
        'shorthand',
        `${APP} app.delete(url, async function (request, reply) { return 1 })`,
      ],
      [
        `${APP} app.get('/', { schema, handler })`,
        'handlerLast',
        `${APP} app.get('/', { schema }, handler)`,
      ],
      [
        `${APP} app.get('/', { handler(request) { return 1 } })`,
        'handlerLast',
        `${APP} app.get('/', function (request) { return 1 })`,
      ],
      // Not fixed: a comment would be lost, or the spread may hold a handler
      [`${APP} app.route({ method: 'GET', /* why */ url: '/', handler })`, 'shorthand'],
      [`${APP} app.get('/', { ...options, handler })`, 'handlerLast'],
      [`${APP} app.get('/', /* why */ { handler })`, 'handlerLast'],
      [`${APP} app['route']({ method: 'GET', url: '/', handler })`, 'shorthand'],
      [`${APP} app.route({ method: 'GET', url: '/', get handler() { return a } })`, 'shorthand'],
      [`${APP} app.route({ method: 'GET', url: '/', *handler() {} })`, 'shorthand'],
      // Hapi, when taken for Fastify
      [
        `import { fastify } from './server.js'; fastify.route({ method: 'GET', path: '/', handler: { file: 'x' } })`,
        'shorthand',
      ],
    ],
  },
  'require-body-schema': {
    valid: [
      `${APP} app.post('/', { schema: undefined, ...options }, handler)`,
      `${APP} app.all('/', { schema: { querystring, response } }, handler)`,
      `${APP} app.post('/', { schema }, handler)`,
      `${APP} app.post('/', { schema: { ...schema } }, handler)`,
      `${APP} app.post('/', { schema: { [part]: body } }, handler)`,
      `${APP} app.post('/', { schema: {}, ...options }, handler)`,
      `${APP} app.route({ method, url: '/', schema: { querystring, response }, handler })`,
      `${APP} app.route({ method: ['POST', method], url: '/', schema: { querystring, response }, handler })`,
      `${APP} app.route({ ...base, url: '/', schema: { querystring, response }, handler })`,
      `${APP} app.post('/', { schema: { querystring, response } }, async (request) => close(request.params.id, request.user))`,
      `${APP} app.post('/', { schema: { querystring, response } }, async ({ params }) => close(params))`,
      `${APP} app.post('/', { schema: { querystring, response } }, async (request) => { const { params } = request; close(params); })`,
      `${APP} app.route({ method: 'POST', url: '/', schema: { querystring, response }, handler: (request) => close(request.id) })`,
      `${APP} const schema = {}; schema.body = body; app.post('/', { schema }, handler)`,
      `${APP} app.post('/', { schema: { body } }, handler)`,
      `${APP} app.get('/', handler)`,
      `${APP} app.delete('/', () => 1)`,
      `${APP} app.post('/', async () => 1)`,
      `${APP} app.post('/', logout); async function logout(request) { return close(request.id) }`,
      `${APP} app.post('/', options, handler)`,
      `${APP} const options = { schema: { body } }; app.post('/', options, handler)`,
      `${APP} const schema = { body }; app.post('/', { schema }, handler)`,
      `${APP} const options = {}; options.schema = { body }; app.post('/', options, handler)`,
      `${APP} const options = {}; Object.assign(options, base); app.post('/', options, handler)`,
      `${APP} let options = {}; app.post('/', options, handler)`,
      `${APP} app.route({ method: ['GET', 'POST'], url: '/', handler })`,
      `courses.post('/', async (request) => save(request.body))`,
    ],
    invalid: [
      [`${APP} app.post('/', { schema: undefined }, handler)`, 'missing'],
      [`${APP} app.post('/', { schema: { body: undefined } }, handler)`, 'missing'],
      [
        `${APP} app.post('/', { ...options, schema: { querystring, response } }, handler)`,
        'missing',
      ],
      [
        `${APP} app.post('/', { schema: { querystring, response } }, async (request) => save(request))`,
        'missing',
      ],
      [
        `${APP} app.post('/', { schema: { querystring, response } }, async (request) => save(request[part]))`,
        'missing',
      ],
      [
        `${APP} app.post('/', { schema: { querystring, response } }, async ({ body }) => save(body))`,
        'missing',
      ],
      [
        `${APP} app.post('/', { schema: { querystring, response } }, async ({ id, ...rest }) => save(rest))`,
        'missing',
      ],
      [
        `${APP} app.post('/', { schema: { querystring, response } }, async (request) => { const { body } = request; save(body); })`,
        'missing',
      ],
      [
        `${APP} app.post('/', { schema: { querystring, response } }, async (...args) => save(args))`,
        'missing',
      ],
      [
        `${APP} app.post('/', { schema: { querystring, response } }, wrap(async (request) => close(request.id)))`,
        'missing',
      ],
      [
        `${APP} app.route({ method: 'POST', url: '/', schema: { querystring, response }, handler(request) { save(request.body); } })`,
        'missing',
      ],
      [
        `${APP} app.route({ method: 'put', url: '/', schema: { querystring, response }, handler })`,
        'missing',
      ],
      [
        `${APP} app.route({ method: ['POST', 'PUT'], url: '/', schema: { querystring, response }, handler })`,
        'missing',
      ],
      [`${APP} app.post('/', async (request) => save(request.body))`, 'missing'],
      [
        `${APP} app.post('/', create); async function create(request) { save(request.body) }`,
        'missing',
      ],
      [`${APP} app.put('/', { preHandler }, handler)`, 'missing'],
      [`${APP} app.patch('/', { schema: { response } }, handler)`, 'missing'],
      [`${APP} app.post('/', { schema: { body: {} } }, handler)`, 'missing'],
      [
        `${APP} const options = { schema: { response } }; app.post('/', options, handler)`,
        'missing',
      ],
      [`${APP} const schema = { response }; app.post('/', { schema }, handler)`, 'missing'],
      [`${APP} app.route({ method: 'POST', url: '/', handler })`, 'missing'],
    ],
  },
  'require-response-schema': {
    valid: [
      `${APP} app.get('/', { schema: undefined, ...options }, handler)`,
      `${APP} app.decorate('cache', new Map()); app.getDecorator('cache').get('key', () => {})`,
      `import { Hono } from 'hono'; const fastify = new Hono(); fastify.get('/', (context) => context.text('x'))`,
      `import express from 'express'; express().get('/a', (request, reply) => {}).get('/b', (request, reply) => {})`,
      `const redis = createClient(); redis.get(key, (error, reply) => {})`,
      `const redis = require('redis').createClient(); redis.get(key, (_, reply) => {})`,
      `${APP} app.get('/', { schema }, handler)`,
      `${APP} const options = { schema, handler }; app.get('/', options)`,
      `${APP} function add(options) { app.get('/', options) }`,
      `${APP} app.get('/', { ...options }, handler)`,
      // Nest, when taken for Fastify
      `import { fastify } from './server.js'; fastify.get(Token, { strict: false })`,
      `${APP} app.route({ method: 'GET', url: '/', schema, handler })`,
      `${APP} app.get('/', { schema: { querystring, response: { 200: user } } }, handler)`,
      `${APP} app.options('/', { schema: { querystring } }, handler)`,
      `${APP} app.get('/', { websocket: true, schema: { querystring } }, handler)`,
      `${APP} app.route({ method, url: '/', schema: { querystring }, handler })`,
      `${APP} app.route({ ...base, url: '/', schema: { querystring }, handler })`,
      `${APP} app.get('/', { schema: { response } }, handler)`,
      `${APP} app.head('/', handler)`,
      `${APP} app.get('/', { websocket: true }, handler)`,
      `${APP} app.get('/', options, handler)`,
      `${APP} const options = { schema: { response } }; app.get('/', options, handler)`,
      `courses.get('/', () => 1)`,
    ],
    invalid: [
      [`${APP} app.get('/', { schema: undefined }, handler)`, 'missing'],
      [`${APP} app.get('/', { schema: { response: undefined } }, handler)`, 'missing'],
      [
        `import fastify from 'fastify'; let app; before(() => { app = fastify().register(x) }); app.get('/', () => 1)`,
        'missing',
      ],
      [`${APP} app.get('/', { preHandler }, handler)`, 'missing'],
      [`${APP} app.route({ method: 'GET', url: '/', handler })`, 'missing'],
      [`${APP} app.get('/', list); async function list() {}`, 'missing'],
      [`${APP} const options = { preHandler }; app.get('/', options, handler)`, 'missing'],
      [`${APP} const list = async () => 1; app.get('/', list)`, 'missing'],
      [`${APP} app.all('/', { schema: { querystring } }, handler)`, 'missing'],
      [
        `${APP} app.route({ method: ['GET', 'HEAD'], url: '/', schema: { querystring }, handler })`,
        'missing',
      ],
      [`${APP} app.get('/', () => 1)`, 'missing'],
      [`${APP} app.delete('/', remove); async function remove() {}`, 'missing'],
      [`${APP} app.get('/', { schema: { response: {} } }, handler)`, 'missing'],
      [
        `${APP} const options = { schema: { querystring } }; app.get('/', options, handler)`,
        'missing',
      ],
      [
        `${APP} app.route({ method: 'GET', url: '/', schema: { querystring }, handler })`,
        'missing',
      ],
    ],
  },
  'consistent-names': {
    valid: [
      `import Fastify from 'fastify'; const fastify = Fastify(); fastify.get('/', async (request, reply) => {})`,
      `import fastify from 'fastify'; const app = fastify(); app.get('/', async (req, _reply) => {})`,
      `${APP} app.register(async (child, opts) => {})`,
      `${APP} const other = fastify()`,
      `${APP} app.addHook('onSend', async (_, __, payload) => {})`,
      `${APP} app.addHook('onRequest', ({ body }, ...rest) => {})`,
      `${APP} app.setErrorHandler((err, request, reply) => {})`,
      `${APP} app.get('/', { websocket: true }, (socket, request) => {})`,
      `${APP} app.get('/', { websocket: true, handler: (socket, request) => {} })`,
      `${APP} app.route({ method: 'GET', url: '/', handler: (request, reply) => { reply.send() }, wsHandler: (socket, request) => {} })`,
      `import { request } from 'undici'; ${APP} app.get('/', async (r) => request(base + r.url))`,
      `import express from 'express'; const server = express(); server.get('/', (req, res) => {})`,
    ],
    invalid: [
      [
        `import Fastify from 'fastify'; const server = Fastify(); start({ server })`,
        'rename',
        `import Fastify from 'fastify'; const fastify = Fastify(); start({ server: fastify })`,
      ],
      [
        `import fastify from 'fastify'; const server = fastify(); server.listen()`,
        'rename',
        `import fastify from 'fastify'; const app = fastify(); app.listen()`,
      ],
      [
        `${APP} app.get('/', async (request, res) => res.send(1))`,
        'rename',
        `${APP} app.get('/', async (request, reply) => reply.send(1))`,
      ],
      [
        `${APP} app.get('/', async (request, _res) => 1)`,
        'rename',
        `${APP} app.get('/', async (request, _reply) => 1)`,
      ],
      [
        `${APP} app.register((child, o = {}, done) => { child.register(routes, o); done() })`,
        'rename',
        `${APP} app.register((child, options = {}, done) => { child.register(routes, options); done() })`,
      ],
      [
        `${APP} app.addHook('onRequest', (request, reply, next) => { next() })`,
        'rename',
        `${APP} app.addHook('onRequest', (request, reply, done) => { done() })`,
      ],
      [
        `${APP} app.get('/', { websocket: true }, (connection, request) => {})`,
        'rename',
        `${APP} app.get('/', { websocket: true }, (socket, request) => {})`,
      ],
      // Not fixed: exported, captured by another variable, or maybe in the wrong place
      [`import Fastify from 'fastify'; export const server = Fastify()`, 'rename'],
      [`import Fastify from 'fastify'; const server = Fastify(); export { server }`, 'rename'],
      [`${APP} app.get('/', (request, res) => { { let reply; res.send(reply) } })`, 'rename'],
      [`${APP} app.get('/', (request, res) => { reply.send() })`, 'rename'],
      [`${APP} app.get('/', (request, res) => { ({ res = 1 } = request) })`, 'rename'],
      [`${APP} app.addHook('onError', (request, reply, done) => { done() })`, 'rename'],
    ],
  },
};

const OPTION_CASES: Record<string, Cases> = {
  'consistent-names': {
    options: [{ instance: ['app'], request: ['req'], reply: ['res'], options: [] }],
    valid: [
      `${APP} app.register((child, anything) => {}); app.get('/', (req, res) => { res.send() })`,
    ],
    invalid: [
      [
        `export default async function (fastify) { fastify.get('/', handler) }`,
        'rename',
        `export default async function (app) { app.get('/', handler) }`,
      ],
    ],
  },
  'route-style': {
    options: ['route'],
    valid: [
      `${APP} app.route({ method: 'GET', url: '/', handler })`,
      `${APP} app.all('/', handler)`,
      `${APP} app.get(...route)`,
      // Express and Nest, when taken for Fastify
      `import { fastify } from './server.js'; fastify.get('/', (req, res, next) => next(), (req, res) => {})`,
      `import { fastify } from './server.js'; fastify.get(Token, { strict: false })`,
      `new Map().get('/', handler)`,
    ],
    invalid: [
      [`${APP} app.get('/', (async () => 1))`, 'route'],
      [
        `${APP} app.get?.('/', options, list,)`,
        'route',
        `${APP} app.route?.({ ...options, method: 'GET', url: '/', handler: list },)`,
      ],
      [
        `${APP} app.get('/', async (request) => 1)`,
        'route',
        `${APP} app.route({ method: 'GET', url: '/', handler: async (request) => 1 })`,
      ],
      [
        `${APP} app.post(url, { schema: { params } }, handler)`,
        'route',
        `${APP} app.route({ method: 'POST', url, schema: { params }, handler })`,
      ],
      [
        `${APP} app.get('/', { schema, handler(request) { return 1 } })`,
        'route',
        `${APP} app.route({ method: 'GET', url: '/', schema, handler(request) { return 1 } })`,
      ],
      [
        `${APP} app.get('/', options, list)`,
        'route',
        `${APP} app.route({ ...options, method: 'GET', url: '/', handler: list })`,
      ],
      [
        `${APP} app.get('/', { ...options, schema }, handler)`,
        'route',
        `${APP} app.route({ ...options, schema, method: 'GET', url: '/', handler })`,
      ],
      // Not fixed: options or handler, a comment would be lost, or a duplicate key
      [`${APP} app.get('/', handler)`, 'route'],
      [`${APP} app.get('/', /* why */ { schema }, handler)`, 'route'],
      [`${APP} app.get('/', { url: '/x' }, list)`, 'route'],
    ],
  },
};

const TYPES = `import type { FastifyReply, FastifyRequest, HookHandlerDoneFunction, RouteHandler, RouteHandlerMethod, RouteOptions } from 'fastify';`;

const TS_CASES: Record<string, Cases> = {
  'require-body-schema': {
    valid: [
      `${APP} app.post('/', { schema: { body } as const }, handler)`,
      `${APP} app.post('/', { schema: {} }, async (request) => close((request as Authenticated).user))`,
    ],
    invalid: [
      [
        `${APP} app.post('/', { schema: {} }, async (request) => save((request as Authenticated).body))`,
        'missing',
      ],
      [
        `${APP} app.route({ method: 'POST' as const, url: '/', schema: { response } satisfies FastifySchema, handler })`,
        'missing',
      ],
    ],
  },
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
  'no-empty-response-schema': {
    valid: [
      `${APP} app.get('/', { schema: { response: { 200: { type: 'object', properties: {} } as const } } }, handler)`,
    ],
    invalid: [
      [
        `${APP} app.get('/', { schema: { response: { 200: { type: 'object' as const } } } as const }, handler)`,
        'empty',
      ],
    ],
  },
  'no-request-url-guard': {
    valid: [],
    invalid: [
      [
        `${APP} app.addHook('onRequest', async (request, reply) => { const url = request.raw.url as string; if (!url!.startsWith('/admin')) return; ${DENY} })`,
        'encoded',
      ],
    ],
  },
  'consistent-names': {
    valid: [`class Server { constructor(private server: FastifyInstance) {} }`],
    invalid: [
      [
        `export function setup(db: Database, server: FastifyInstance) { server.get('/', handler) }`,
        'rename',
        `export function setup(db: Database, fastify: FastifyInstance) { fastify.get('/', handler) }`,
      ],
    ],
  },
  'require-hook-completion': {
    valid: [
      `${APP} app.addHook('onRequest', function (this: FastifyInstance, request, reply, done) { done() })`,
    ],
    invalid: [],
  },
  'no-mix-async-callback': {
    valid: [
      `type App = Express | Main; type Main = App; function setup(x: App, y: Fastify) { x.register(async (a, b, c) => {}) }`,
      `type App = { x: FastifyInstance }; function setup(x: App) { x.register(async (a, b, c) => {}) }`,
      `${APP} app.addHook('preHandler', async function (this: FastifyInstance, request, reply) {})`,
      `export default async function audit(log: FastifyLoggerInstance, options, done) {}`,
      `function format(x: Registry) { x.register(async (a, b, c) => {}) } format(fastify)`,
      `const load = (): FastifyPluginOptions => async (a, b, c) => {}`,
      `function load(): FastifyPluginAsync { async function find(a, b, c) {} return plugin }`,
      `function load(): FastifyPluginAsync { run(async (a, b, c) => {}); return plugin }`,
      `const plugin = (async (a, b, c) => {}) as Handler`,
      `import fastify from 'fastify'; declare function build(): unknown; build().register(async (a, b, c) => {})`,
    ],
    invalid: [
      [
        `import fastify from 'fastify'; declare function log(): void; function build() { return fastify() } build().register(async (a, b, c) => {})`,
        'mixed',
      ],
      [`import create = require('fastify'); create().register(async (a, b, c) => {})`, 'mixed'],
      [
        `function setup(app: FastifyInstance) { app.addHook('onReady', async (done) => {}) }`,
        'mixed',
      ],
      [
        `import fastify = require('fastify'); const app = fastify() as App; app.addHook('onReady', async (done) => {})`,
        'mixed',
      ],
      [`const plugin: FastifyPluginAsync = async (app, options, done) => {}`, 'mixed'],
      [
        `const plugin: FastifyPluginCallback = (app) => { app.addHook('onReady', async (done) => {}) }`,
        'mixed',
      ],
      [
        `${APP} app.addHook('preHandler', async function (this: FastifyInstance, request, reply, done) {})`,
        'mixed',
      ],
      [`export default async function (this: void, fastify, options, done) {}`, 'mixed'],
      [
        `function setup(x: FastifyInstance & { db: Database }) { x.register(async (a, b, c) => {}) }`,
        'mixed',
      ],
      [
        `function setup(x: Server | FastifyInstance) { x.register(async (a, b, c) => {}) }`,
        'mixed',
      ],
      [`const x = build() as FastifyInstance; x.register(async (a, b, c) => {})`, 'mixed'],
      [
        `abstract class Server { abstract x: FastifyInstance; start(): void; start() { this.x.register(async (a, b, c) => {}) } }`,
        'mixed',
      ],
      [
        `function setup(x) { x.get('/', async (request, res: FastifyReply) => {}); x.register(async (a, b, c) => {}) }`,
        'mixed',
      ],
      [
        `function routes(db): FastifyPluginAsync { if (db) { return async (x, options, done) => {} } }`,
        'mixed',
      ],
      [`const routes = (db): FastifyPluginAsync => async (x, options, done) => {}`, 'mixed'],
      [
        `class Server { constructor(private x: FastifyInstance) {} start() { this.x.register(async (a, b, c) => {}) } }`,
        'mixed',
      ],
      [
        `class Server { private x?: FastifyInstance; start() { this.x?.register(async (a, b, c) => {}) } }`,
        'mixed',
      ],
      [`let x: FastifyInstance | undefined = build(); x?.register(async (a, b, c) => {})`, 'mixed'],
      [`function setup(x: fastify.FastifyInstance) { x.register(async (a, b, c) => {}) }`, 'mixed'],
      [`function setup(x: FastifyInstanceWithZod) { x.register(async (a, b, c) => {}) }`, 'mixed'],
      [
        `type App = FastifyInstance; function setup(x: App) { x.register(async (a, b, c) => {}) }`,
        'mixed',
      ],
      [
        `type App = Base | null; type Base = FastifyInstance<Server>; function setup(x: App) { x.register(async (a, b, c) => {}) }`,
        'mixed',
      ],
      [`export default (async (x, options, done) => {}) satisfies FastifyPluginAsync`, 'mixed'],
      [`export default (async (x, options, done) => {}) as FastifyPluginAsync<Options>`, 'mixed'],
    ],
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
