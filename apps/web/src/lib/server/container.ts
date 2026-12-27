import { HEALTH_URLS } from '$app/env/private';
import { httpProbe } from '@template/adapters/health/http-probe';
import type { HealthPorts } from '@template/core/health/ports';

export interface Container {
	readonly health: HealthPorts;
}

export const container: Container = {
	health: { probes: HEALTH_URLS.map(httpProbe) }
};
