import { afterEach, beforeEach, inject } from 'vitest';
import { PROBE } from './switch';

declare module 'vitest' {
	interface ProvidedContext {
		mutant: number;
	}
	interface TaskMeta {
		mutants?: number[];
	}
}

const active = inject('mutant');
const outside = new Set<number>();
let reached = outside;
Object.assign(globalThis, {
	[PROBE]: (id: number) => {
		reached.add(id);
		return id === active;
	}
});

beforeEach(() => {
	reached = new Set();
});
// Mutants reached by module init or a beforeAll count for every test in the file.
afterEach(({ task }) => {
	task.meta.mutants = [...reached];
	task.file.meta.mutants = [...outside];
	reached = outside;
});
