import { afterEach, beforeEach, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError } from './app-error';
import { apiError, failFrom, handleError } from './http';
import { configureLog, type LogRecord } from './log';
import { parse } from './parse';

const records: LogRecord[] = [];
const TRACE = 'a'.repeat(32);

beforeEach(() => {
	records.length = 0;
	configureLog({
		sink: (_level, record) => void records.push(record),
		context: () => ({ trace_id: TRACE })
	});
});

afterEach(() => {
	configureLog({});
});

type Caught = Parameters<typeof handleError>[0];

const caught = (kind: string, error: unknown): Caught =>
	({ kind, error, event: {} }) as unknown as Caught;

function refused(run: () => unknown): unknown {
	try {
		return run();
	} catch (error) {
		return error;
	}
}

it('gives a form the refused fields as codes and logs nothing', () => {
	const error = refused(() => parse(z.object({ url: z.url() }), { url: 'x' }));
	expect(failFrom(error)).toMatchObject({
		status: 400,
		data: { code: 'invalid', fields: { url: 'url' } }
	});
	expect(records).toEqual([]);
});

it('answers an API caller with the status and only the code', async () => {
	const response = apiError(new AppError('rate_limited', 'slow down, 10.0.0.1'));
	expect(response.status).toBe(429);
	expect(await response.json()).toEqual({ code: 'rate_limited' });
	expect(records).toEqual([]);
});

it('rethrows what is not an AppError so the real bug still reaches the hook', () => {
	expect(() => failFrom(new Error('boom'))).toThrow('boom');
	expect(() => apiError(new Error('boom'))).toThrow('boom');
});

it('logs a server-side failure and answers with its reference, never its message', async () => {
	const response = apiError(new AppError('internal', 'disk full on 10.0.0.1'));
	expect(response.status).toBe(500);
	expect(await response.json()).toEqual({ code: 'internal', id: TRACE });
	expect(records).toMatchObject([
		{
			level: 'error',
			event: 'unhandled_error',
			errorId: TRACE,
			error: { message: 'disk full on 10.0.0.1' }
		}
	]);
});

it('keeps the code of an error the app threw itself', async () => {
	expect(await handleError(caught('app', { code: 'not_found' }))).toEqual({ code: 'not_found' });
});

it.each([
	[401, 'unauthorized'],
	[403, 'forbidden'],
	[404, 'not_found'],
	[413, 'too_large'],
	[418, 'invalid']
])('maps the %i SvelteKit raises itself to %s', async (status, code) => {
	expect(await handleError(caught('framework', { status, message: 'x' }))).toEqual({ code });
});

it('hands a client error its own status back without logging it', async () => {
	expect(await handleError(caught('unknown', new AppError('forbidden', 'admins only')))).toEqual({
		status: 403,
		message: 'Forbidden',
		code: 'forbidden'
	});
	expect(records).toEqual([]);
});

it('answers an unexpected failure with a generic 500 and no internals', async () => {
	const result = await handleError(caught('unknown', new Error('password=hunter2')));
	expect(result).toEqual({ status: 500, message: 'Internal error', code: 'internal', id: TRACE });
	expect(records).toMatchObject([{ event: 'unhandled_error', errorId: TRACE }]);
});

it.each([
	[
		'a refused connection',
		Object.assign(new Error('Unable to connect'), { code: 'ConnectionRefused' })
	],
	[
		'a connection failure behind another error',
		new Error('query failed', {
			cause: Object.assign(new Error('connect'), { code: 'ECONNREFUSED' })
		})
	],
	['a use case that says so', new AppError('unavailable', 'the queue does not answer')]
])('answers %s with 503, a warning and not an incident', async (_, error) => {
	expect(await handleError(caught('unknown', error))).toEqual({
		status: 503,
		message: 'Service Unavailable',
		code: 'unavailable',
		id: TRACE
	});
	expect(records).toMatchObject([{ level: 'warn', event: 'unavailable' }]);
});

it('mints a reference when there is no trace', async () => {
	configureLog({ sink: (_level, record) => void records.push(record) });
	const result = await handleError(caught('unknown', new Error('x')));
	expect(result).toMatchObject({ id: records[0]?.['errorId'] });
	expect(records[0]?.['errorId']).toMatch(/^[\da-f-]{36}$/);
});

it('treats an AppError that says internal as an incident', async () => {
	expect(await handleError(caught('unknown', new AppError('internal', 'lost')))).toEqual({
		status: 500,
		message: 'Internal error',
		code: 'internal',
		id: TRACE
	});
	expect(records).toMatchObject([{ level: 'error', event: 'unhandled_error' }]);
});
