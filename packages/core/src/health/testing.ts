import type { Probe } from './ports';

export function fakeProbe(name: string, check: Probe['check'] = () => Promise.resolve()): Probe {
	return { name, check };
}
