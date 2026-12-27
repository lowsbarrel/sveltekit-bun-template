import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished, vi } from 'vitest';
import { ROOT } from '../lib/files';
import { mutantsOf } from './mutants';
import { mutate } from './session';

const CODE = `export function countTo(limit: number): number {
	let n = 0;
	while (n < limit) n += 1;
	return n;
}
export const isLong = (n: number) => n >= 10;
export const isOdd = (n: number) => n % 2 === 1;
`;
const SPEC = `import { expect, it } from 'vitest';
import { countTo, isLong } from './count';
it('counts', () => expect(countTo(3)).toBe(3));
it('is long', () => expect(isLong(11)).toBe(true));
`;
const CONFIG = `export default {
	test: { projects: [{ test: { name: 'node', include: ['*.spec.ts'] } }] }
};
`;

function repo(spec: string): string {
	const root = realpathSync(mkdtempSync(join(tmpdir(), 'template-mutation-')));
	onTestFinished(() => {
		rmSync(root, { recursive: true, force: true });
	});
	symlinkSync(join(ROOT, 'node_modules'), join(root, 'node_modules'));
	writeFileSync(join(root, 'count.ts'), CODE);
	writeFileSync(join(root, 'count.spec.ts'), spec);
	writeFileSync(join(root, 'vitest.config.ts'), CONFIG);
	return root;
}

const MUTANTS = mutantsOf('count.ts', CODE).map((m, id) => ({ ...m, id }));
const SPECS = new Map([['count.ts', new Set(['count.spec.ts'])]]);

it('kills, times out an endless loop and goes on, and tells survivors from uncovered', async () => {
	const seen: string[] = [];
	await mutate(MUTANTS, SPECS, (m, outcome) => seen.push(`${m.line} ${m.operator} ${outcome}`), {
		root: repo(SPEC),
		patience: 1500
	});
	expect(seen).toEqual([
		'3 flip-comparison killed',
		'3 move-boundary killed',
		'3 swap-arithmetic timed out',
		'6 flip-comparison killed',
		'6 move-boundary survived',
		'7 flip-comparison uncovered',
		'7 swap-arithmetic uncovered'
	]);
}, 60_000);

it('refuses to judge with specs that already fail', async () => {
	const root = repo(SPEC.replace('toBe(3)', 'toBe(4)'));
	await expect(mutate(MUTANTS, SPECS, vi.fn(), { root })).rejects.toThrow('count.spec.ts');
}, 60_000);
