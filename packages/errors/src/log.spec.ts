import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { configureLog, jsonLineSink, log, logContext, spanSafe, type LogRecord } from './log';

const records: LogRecord[] = [];

beforeEach(() => {
	records.length = 0;
});

afterEach(() => {
	vi.restoreAllMocks();
	configureLog({});
});

it('stamps level, event, context and fields, letting the call site win', () => {
	configureLog({
		sink: (_level, record) => void records.push(record),
		context: () => ({ instance: 'i1', run: 'from-context' })
	});
	log.info('boot');
	log.warn('job_failed', { run: 'from-call', attempt: 2 });
	log.error('boom');

	expect(records.map((record) => record.level)).toEqual(['info', 'warn', 'error']);
	expect(records[1]).toMatchObject({
		event: 'job_failed',
		instance: 'i1',
		run: 'from-call',
		attempt: 2
	});
	expect(records[0]).toMatchObject({ event: 'boot', run: 'from-context' });
	expect(records[0]?.time).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
	expect(logContext()).toEqual({ instance: 'i1', run: 'from-context' });
});

it('never lets a field rename the event or relabel the stamps of the line', () => {
	configureLog({
		sink: (_level, record) => void records.push(record),
		context: () => ({ service: 'app', trace_id: 't1', span_id: 's1' })
	});
	log.warn('restart_failed', {
		event: 'request_failed',
		level: 'error',
		time: 'never',
		service: 'queue',
		trace_id: 'x',
		span_id: 'y',
		restarted: 'queue'
	});

	expect(records[0]).toMatchObject({
		event: 'restart_failed',
		level: 'warn',
		service: 'app',
		trace_id: 't1',
		span_id: 's1',
		restarted: 'queue'
	});
	expect(records[0]?.time).not.toBe('never');
});

it('serializes an error with its code and cause chain, and passes other values through', () => {
	configureLog({ sink: (_level, record) => void records.push(record) });
	const cause = Object.assign(new Error('socket closed'), { code: 'ECONNRESET' });
	log.error('upload_failed', {
		error: new Error('upload failed', { cause }),
		bytes: 10,
		note: null
	});

	expect(records[0]?.['error']).toMatchObject({
		name: 'Error',
		message: 'upload failed',
		cause: {
			name: 'Error',
			message: 'socket closed',
			code: 'ECONNRESET'
		}
	});
	expect(JSON.stringify(records[0]?.['error'])).toMatch(/"stack":"Error: upload failed/);
	expect(records[0]?.['bytes']).toBe(10);
	expect(records[0]?.['note']).toBeNull();
});

it('keeps the status, fields, Postgres location, nested errors and SDK status of an error', () => {
	configureLog({ sink: (_level, record) => void records.push(record) });
	const pg = Object.assign(new Error('duplicate key'), {
		code: '23505',
		constraint: 'note_owner_name_unique',
		table: 'note',
		column: undefined
	});
	log.error('save_failed', {
		error: new AggregateError([pg, Object.assign(new Error('bad'), { statusCode: 502 })], 'both', {
			cause: Object.assign(new Error('refused'), { status: 503, fields: { name: 'taken' } })
		})
	});

	expect(records[0]?.['error']).toMatchObject({
		name: 'AggregateError',
		errors: [
			{ code: '23505', constraint: 'note_owner_name_unique', table: 'note' },
			{ statusCode: 502 }
		],
		cause: { status: 503, fields: { name: 'taken' } }
	});
	expect(JSON.stringify(records[0])).not.toContain('"column"');
});

it('strips credentials and query tokens from URLs in an error message and stack', () => {
	configureLog({ sink: (_level, record) => void records.push(record) });
	log.error('fetch_failed', {
		error: new Error('GET https://svc:hunter2@api.example.com/v1?api_key=sk-123 refused')
	});
	const text = JSON.stringify(records[0]);
	expect(text).toContain('https://api.example.com/v1 refused');
	expect(text).not.toContain('hunter2');
	expect(text).not.toContain('sk-123');
});

it('writes one JSON line per record to stderr, where a log collector reads it', () => {
	const write = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
	jsonLineSink('info', {
		time: '2026-01-01T10:00:00.000Z',
		level: 'info',
		event: 'started',
		run: 'r1'
	});
	expect(write).toHaveBeenCalledWith(
		'{"time":"2026-01-01T10:00:00.000Z","level":"info","event":"started","run":"r1"}\n'
	);
});

it('resets a configured sink and context when it is configured without them', () => {
	const info = vi.spyOn(console, 'info').mockReturnValue(undefined);
	configureLog({
		sink: (_level, record) => void records.push(record),
		context: () => ({ instance: 'i1' })
	});
	configureLog({});
	log.info('boot');

	expect(records).toEqual([]);
	expect(logContext()).toEqual({});
	expect(info).toHaveBeenCalledWith(expect.objectContaining({ event: 'boot', level: 'info' }));
});

it('never writes a client IP address or user agent', () => {
	configureLog({ sink: (_level, record) => void records.push(record) });
	log.warn('sign_in_throttled', {
		ip: '203.0.113.7',
		ipAddress: '203.0.113.7',
		userAgent: 'Mozilla/5.0',
		user_agent: 'Mozilla/5.0',
		address: '203.0.113.7',
		userId: 'u1'
	});

	expect(Object.keys(records[0] ?? {}).toSorted()).toEqual(['event', 'level', 'time', 'userId']);
});

it('drops the bound params a failed query appends, in the error and its causes', () => {
	configureLog({ sink: (_level, record) => void records.push(record) });
	const query = new Error('Failed query: select 1 where x = $1\nparams: hunter2,a@example.com');
	log.error('db_failed', { error: new Error('outer', { cause: query }) });
	const text = JSON.stringify(records[0]);
	expect(text).toContain('Failed query: select 1 where x = $1');
	expect(text).not.toContain('hunter2');
});

it('gives a span the name, message and stack of an error, cleaned', () => {
	const error = new TypeError('GET https://u:hunter2@api.example.com/x');
	const safe = spanSafe(error);
	expect(safe).toMatchObject({ name: 'TypeError', message: 'GET https://api.example.com/x' });
	expect(safe.stack).toContain('log.spec.ts');
	expect(safe.stack).not.toContain('hunter2');
	delete error.stack;
	expect(spanSafe(error)).not.toHaveProperty('stack');
});
