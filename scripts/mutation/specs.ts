import ts from 'typescript';
import type { Files } from '../lib/files';
import { resolveImport } from '../lib/resolve';

// Specs importing the target decide its mutants; a file no spec imports falls back to specs one import further.
const HOPS = 2;

export function specIndex(files: Files): (target: string) => string[] {
	const imports = new Map<string, string[]>();
	const importsOf = (file: string): string[] => {
		let found = imports.get(file);
		if (found === undefined) {
			found = ts
				.preProcessFile(files.read(file), true, false)
				.importedFiles.flatMap((ref) => resolveImport(file, ref.fileName, files.has) ?? []);
			imports.set(file, found);
		}
		return found;
	};
	const reachedBy = Array.from({ length: HOPS }, () => new Map<string, Set<string>>());
	const specs = files.list.filter((p) => p.endsWith('.spec.ts') && !p.startsWith('apps/'));
	for (const spec of specs) {
		const seen = new Set([spec]);
		let frontier = [spec];
		for (const byFile of reachedBy) {
			frontier = frontier.flatMap(importsOf).filter((file) => !seen.has(file) && seen.add(file));
			for (const file of frontier) {
				const set = byFile.get(file) ?? new Set();
				set.add(spec);
				byFile.set(file, set);
			}
		}
	}
	return (target) => {
		const near = reachedBy.find((byFile) => byFile.has(target))?.get(target);
		return [...(near ?? [])].toSorted();
	};
}
