// A mutant no spec can notice, by the key the runner prints, with the proof that behaviour stays the same.
export const EQUIVALENT: Readonly<Record<string, string>> = {};

export interface Run {
	files: ReadonlySet<string>;
	existing: ReadonlySet<string>;
	killed: ReadonlySet<string>;
}

export function stale(entries: Readonly<Record<string, string>>, run: Run): string[] {
	return Object.keys(entries).filter(
		(key) =>
			run.files.has(key.slice(0, key.indexOf(' '))) &&
			(!run.existing.has(key) || run.killed.has(key))
	);
}
