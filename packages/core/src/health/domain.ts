export const PROBE_TIMEOUT_MS = 2_000;

export interface ProbeResult {
	name: string;
	up: boolean;
}

export function failing(results: readonly ProbeResult[]): string[] {
	return results.filter(({ up }) => !up).map(({ name }) => name);
}
