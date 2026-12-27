import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { httpProbe } from './http-probe';
import { installTracing, withSpan } from '../trace/trace';

let server: Server;
let url: URL;
let status: number;
let headers: IncomingHttpHeaders;

beforeEach(async () => {
	status = 200;
	server = createServer((request, response) => {
		({ headers } = request);
		if (request.url === '/stuck') return;
		response.writeHead(status).end('ok');
	});
	await new Promise<void>((resolve) => {
		server.listen(0, '127.0.0.1', resolve);
	});
	url = new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/health`);
});

afterEach(() => {
	server.closeAllConnections();
	server.close();
});

const second = () => AbortSignal.timeout(1_000);

it('passes on a 2xx and carries the trace to the service it asks', async () => {
	const stop = installTracing('test', { endpoint: undefined });
	await withSpan('health', {}, () => httpProbe(url).check(second()));
	await stop();
	expect(headers['traceparent']).toMatch(/^00-[\da-f]{32}-[\da-f]{16}-0\d$/);
});

it('fails on an error status and on a service that is not there', async () => {
	status = 500;
	await expect(httpProbe(url).check(second())).rejects.toMatchObject({
		code: 'unavailable',
		message: 'answered 500'
	});
	await expect(httpProbe(new URL('http://127.0.0.1:1/')).check(second())).rejects.toThrow();
});

it('stops when its deadline passes', async () => {
	const stuck = httpProbe(new URL('/stuck', url));
	await expect(stuck.check(AbortSignal.timeout(20))).rejects.toMatchObject({
		name: 'TimeoutError'
	});
});
