import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { configureLog, type LogRecord } from '@template/errors/log';
import { PROBE_TIMEOUT_MS } from './domain';
import { checkHealth } from './service';
import { fakeProbe } from './testing';

const records: LogRecord[] = [];

beforeEach(() => {
	records.length = 0;
	configureLog({ sink: (_level, record) => void records.push(record) });
});

afterEach(() => {
	configureLog({});
});

it('is healthy when every probe answers, and when there is nothing to probe', async () => {
	expect(await checkHealth({ probes: [fakeProbe('queue'), fakeProbe('mail')] })).toEqual({
		status: 'ok'
	});
	expect(await checkHealth({ probes: [] })).toEqual({ status: 'ok' });
});

it('is unavailable when one probe fails, and logs which one and why', async () => {
	const probes = [
		fakeProbe('queue'),
		fakeProbe('mail', () => Promise.reject(new Error('refused')))
	];
	await expect(checkHealth({ probes })).rejects.toMatchObject({
		code: 'unavailable',
		message: 'not answering: mail'
	});
	expect(records).toMatchObject([
		{ event: 'health_probe_failed', probe: 'mail', error: { message: 'refused' } }
	]);
});

it('gives up on a probe that never answers and ignores its signal', async () => {
	vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
		expect(ms).toBe(PROBE_TIMEOUT_MS);
		const controller = new AbortController();
		queueMicrotask(() => {
			controller.abort();
		});
		return controller.signal;
	});
	const stuck = fakeProbe('queue', () => Promise.withResolvers<undefined>().promise);
	await expect(checkHealth({ probes: [stuck] })).rejects.toMatchObject({ code: 'unavailable' });
});
