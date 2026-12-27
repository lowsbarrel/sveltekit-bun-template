import type { Probe } from '@template/core/health/ports';
import { AppError } from '@template/errors/app-error';
import { send } from '../http/client';

export function httpProbe(url: URL): Probe {
	return {
		name: url.host,
		async check(signal) {
			const response = await send(url, { signal });
			await response.body?.cancel();
			if (!response.ok) throw new AppError('unavailable', `answered ${response.status}`);
		}
	};
}
