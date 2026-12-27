import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const ROOT = join(import.meta.dirname, '../..');

// Only specs and what only specs render are skipped: a fixture or harness that ships is checked like any source.
export const isTest = (path: string) =>
	/\.(spec|test)\.ts$|\.spec-fixture\.(ts|svelte)$/.test(path);

export interface Files {
	readonly root: string;
	readonly list: readonly string[];
	readonly has: (path: string) => boolean;
	readonly read: (path: string) => string;
	readonly under: (dir: string, ...suffixes: string[]) => string[];
	readonly sources: (dir: string, ...suffixes: string[]) => string[];
}

function listed(root: string): string[] {
	const git = Bun.spawnSync(['git', 'ls-files', '-co', '--exclude-standard', '-z'], { cwd: root });
	if (git.exitCode === 0)
		return git.stdout
			.toString()
			.split('\0')
			.filter(
				(p) => p !== '' && statSync(join(root, p), { throwIfNoEntry: false })?.isFile() === true
			);
	return readdirSync(root, { recursive: true, withFileTypes: true })
		.filter((d) => d.isFile())
		.map((d) => relative(root, join(d.parentPath, d.name)).split(sep).join('/'))
		.filter((p) => !/(^|\/)(node_modules|\.git)\//.test(p));
}

function stagedIndex(root: string): { list: string[]; diverged: Map<string, string> } {
	const git = (...args: string[]) => {
		const run = Bun.spawnSync(['git', ...args], { cwd: root });
		if (run.exitCode !== 0) throw new Error(`git ${args.join(' ')} failed in ${root}`);
		return run.stdout.toString().split('\0');
	};
	const changed = new Set(git('diff', '--name-only', '-z'));
	const blobs = new Map<string, string>();
	for (const entry of git('ls-files', '-s', '-z')) {
		const [, mode, sha, path] = /^(\d+) ([0-9a-f]+) \d\t(.+)$/s.exec(entry) ?? [];
		if (mode !== undefined && mode !== '160000' && sha !== undefined && path !== undefined)
			blobs.set(path, sha);
	}
	return {
		list: [...blobs.keys()],
		diverged: new Map([...blobs].filter(([path]) => changed.has(path)))
	};
}

// staged reads the git index, so a pre-commit check sees what will be committed, not the working tree.
export function index(root = ROOT, staged = false): Files {
	const stage = staged ? stagedIndex(root) : undefined;
	const text = new Map<string, string | undefined>();
	const load = (path: string) => {
		const sha = stage?.diverged.get(path);
		if (sha === undefined) return readFileSync(join(root, path), 'utf8');
		const git = Bun.spawnSync(['git', 'cat-file', 'blob', sha], { cwd: root });
		return git.exitCode === 0 ? git.stdout.toString() : undefined;
	};
	const read = (path: string) => {
		if (!text.has(path))
			try {
				text.set(path, load(path));
			} catch {
				text.set(path, undefined);
			}
		return text.get(path);
	};
	const list = stage?.list ?? listed(root);
	const known = new Set(list);
	const under = (dir: string, ...suffixes: string[]) =>
		list.filter(
			(p) =>
				(dir === '' || p.startsWith(`${dir}/`)) &&
				(suffixes.length === 0 || suffixes.some((s) => p.endsWith(s)))
		);
	return {
		root,
		list,
		has: (path) => known.has(path),
		read: (path) => {
			const code = known.has(path) ? read(path) : undefined;
			if (code === undefined) throw new Error(`${path} is not a repository file`);
			return code;
		},
		under,
		sources: (dir, ...suffixes) => under(dir, ...suffixes).filter((p) => !isTest(p))
	};
}
