import { AppError } from '@template/errors/app-error';
import { log } from '@template/errors/log';
import { failing, PROBE_TIMEOUT_MS, type ProbeResult } from './domain';
import type { HealthPorts, Probe } from './ports';

// A probe that ignores its signal still loses the race, so the answer never waits for it.
async function run(probe: Probe): Promise<ProbeResult> {
	const signal = AbortSignal.timeout(PROBE_TIMEOUT_MS);
	const expired = new Promise<never>((_, reject) => {
		signal.addEventListener('abort', () => {
			reject(new AppError('unavailable', `no answer in ${PROBE_TIMEOUT_MS} ms`));
		});
	});
	try {
		await Promise.race([probe.check(signal), expired]);
		return { name: probe.name, up: true };
	} catch (error) {
		log.warn('health_probe_failed', { probe: probe.name, error });
		return { name: probe.name, up: false };
	}
}

export async function checkHealth({ probes }: HealthPorts): Promise<{ status: 'ok' }> {
	const down = failing(await Promise.all(probes.map(run)));
	if (down.length > 0) throw new AppError('unavailable', `not answering: ${down.join(', ')}`);
	return { status: 'ok' };
}
