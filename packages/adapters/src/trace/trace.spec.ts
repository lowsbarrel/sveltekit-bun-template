import { context, propagation, trace } from '@opentelemetry/api';
import { InMemorySpanExporter, SimpleSpanProcessor } from '@opentelemetry/sdk-trace';
import { AppError } from '@template/errors/app-error';
import { configureLog, log } from '@template/errors/log';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { currentTrace, installTracing, serverSpan, withSpan } from './trace';

let spans: InMemorySpanExporter;
let lines: Record<string, unknown>[];
let stop: () => Promise<void>;

function install(record = true): void {
	const processors = record ? [new SimpleSpanProcessor({ exporter: spans })] : [];
	stop = installTracing('test', { endpoint: undefined, processors });
}

beforeEach(() => {
	lines = [];
	spans = new InMemorySpanExporter();
	vi.spyOn(process.stderr, 'write').mockImplementation((text) => {
		lines.push(JSON.parse(String(text)) as Record<string, unknown>);
		return true;
	});
});

afterEach(async () => {
	await stop();
	trace.disable();
	context.disable();
	propagation.disable();
	configureLog({});
});

it('joins a log line to its request and to the fields of the spans around it', async () => {
	install();
	await serverSpan('GET', '/notes/[id]', async (respond) => {
		await withSpan('notes read', { noteId: 'n1' }, () => {
			log.info('note_read');
			return Promise.resolve();
		});
		respond(200);
		return new Response();
	});
	const [inner, outer] = spans.getFinishedSpans();
	expect(outer).toMatchObject({
		name: 'GET /notes/[id]',
		attributes: { 'http.route': '/notes/[id]', 'http.response.status_code': 200 }
	});
	expect(lines).toMatchObject([
		{
			event: 'note_read',
			service: 'test',
			route: '/notes/[id]',
			noteId: 'n1',
			trace_id: outer?.spanContext().traceId,
			span_id: inner?.spanContext().spanId
		}
	]);
});

it('still gives every request a trace id when nothing is exported', async () => {
	install(false);
	const ids = await withSpan('work', {}, () => Promise.resolve(currentTrace()));
	expect(ids?.trace_id).toMatch(/^[\da-f]{32}$/);
	expect(currentTrace()).toBeUndefined();
});

it('marks a span failed by an unexpected error, without its secrets, and not by a refusal', async () => {
	install();
	const failing = (error: Error) => withSpan('work', {}, () => Promise.reject(error));
	await expect(failing(new Error('GET https://u:pw@host/x?key=1'))).rejects.toThrow('GET');
	await expect(failing(new AppError('not_found', 'no such note'))).rejects.toThrow('no such note');
	const [failed, refused] = spans.getFinishedSpans();
	expect(failed?.status).toEqual({ code: 2, message: 'GET https://host/x' });
	expect(refused?.status.code).toBe(0);
});
