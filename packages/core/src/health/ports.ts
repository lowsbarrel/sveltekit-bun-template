export interface Probe {
	readonly name: string;
	check(signal: AbortSignal): Promise<void>;
}

export interface HealthPorts {
	readonly probes: readonly Probe[];
}
