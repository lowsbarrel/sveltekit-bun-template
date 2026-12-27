import { ROOT } from '../lib/files';
import type { Mutant } from './mutants';

export type Ranges = Map<string, [first: number, last: number][]>;

export function changedLines(diff: string, untracked: readonly string[] = []): Ranges {
	const ranges: Ranges = new Map(untracked.map((file) => [file, [[1, Infinity]]]));
	let file: string | undefined;
	for (const line of diff.split('\n')) {
		if (line.startsWith('+++ ')) file = line.startsWith('+++ b/') ? line.slice(6) : undefined;
		const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
		if (file === undefined || hunk === null) continue;
		const first = Number(hunk[1]);
		const count = Number(hunk[2] ?? 1);
		if (count > 0) ranges.set(file, [...(ranges.get(file) ?? []), [first, first + count - 1]]);
	}
	return ranges;
}

export function touches(m: Mutant, code: string, ranges: Ranges): boolean {
	const last = m.line + (code.slice(m.start, m.end).match(/\n/g)?.length ?? 0);
	return (ranges.get(m.file) ?? []).some(([first, end]) => first <= last && m.line <= end);
}

function git(...args: string[]): string {
	const run = Bun.spawnSync(['git', ...args], { cwd: ROOT });
	if (run.exitCode !== 0) throw new Error(`git ${args.join(' ')}: ${run.stderr.toString().trim()}`);
	return run.stdout.toString();
}

// The merge-base against the working tree covers commits on the branch, staged and unstaged edits.
export function changedSince(base: string): Ranges {
	const fork = git('merge-base', base, 'HEAD').trim();
	const untracked = git('ls-files', '-o', '--exclude-standard').split('\n').filter(Boolean);
	const plain = ['-U0', '--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/'];
	return changedLines(git('diff', ...plain, fork), untracked);
}
