import { parseArgs } from 'node:util';
import { index } from '../lib/files';
import { EQUIVALENT, stale } from './equivalent';
import { mutantsOf } from './mutants';
import { changedSince, touches } from './scope';
import { mutate, type Outcome } from './session';
import { specIndex } from './specs';
import type { Numbered } from './switch';

const BASE = 'origin/main';
const TARGETS = ['packages/core/src/**/*.ts', 'packages/errors/src/**/*.ts'];
const HARNESS = /(?:^|\/)testing\.ts$|\.d\.ts$/;

const { values } = parseArgs({
	options: {
		all: { type: 'boolean' },
		files: { type: 'string', multiple: true },
		list: { type: 'boolean' }
	}
});

const started = Date.now();
const files = index();
const globs = (values.files ?? TARGETS).map((glob) => new Bun.Glob(glob));
const ranges = values.all || values.files ? undefined : changedSince(BASE);
const scoped = files
	.sources('', '.ts')
	.filter((f) => !HARNESS.test(f) && globs.some((g) => g.match(f)) && (ranges?.has(f) ?? true))
	.map((file) => {
		const code = files.read(file);
		return { file, code, all: mutantsOf(file, code) };
	});
if (values.files && scoped.length === 0) {
	console.error(`no source file matches ${values.files.join(' ')}`);
	process.exit(1);
}
const mutants: Numbered[] = scoped
	.flatMap(({ code, all }) => all.filter((m) => ranges === undefined || touches(m, code, ranges)))
	.map((m, id) => ({ ...m, id }));

const show = (status: string, m: Numbered) => {
	console.log(`${status}${m.file}:${m.line} ${m.key.slice(m.file.length + 1)}`);
};
const outcomes = new Map<Outcome | 'equivalent', Numbered[]>();
const of = (outcome: Outcome | 'equivalent') => outcomes.get(outcome) ?? [];

if (values.list) for (const m of mutants) show('', m);
if (values.list || mutants.length === 0) {
	console.log(`${mutants.length} mutants${ranges ? ` on lines changed since ${BASE}` : ''}`);
	if (values.list) process.exit(0);
} else {
	const specsOf = specIndex(files);
	const specs = new Map(scoped.map(({ file }) => [file, new Set(specsOf(file))]));
	await mutate(mutants, specs, (m, outcome) => {
		const missed = outcome === 'survived' || outcome === 'uncovered';
		const status = missed && Object.hasOwn(EQUIVALENT, m.key) ? 'equivalent' : outcome;
		outcomes.set(status, [...of(status), m]);
		show(status.padEnd(11), m);
	});
}

const killed = [...of('killed'), ...of('timed out')];
const failing = [...of('survived'), ...of('uncovered')];
const rotten = stale(EQUIVALENT, {
	files: new Set(scoped.map((s) => s.file)),
	existing: new Set(scoped.flatMap((s) => s.all.map((m) => m.key))),
	killed: new Set(killed.map((m) => m.key))
});
if (mutants.length > 0) {
	const counts = [
		`${of('killed').length} killed`,
		`${of('timed out').length} timed out`,
		`${of('survived').length} survived`,
		`${of('uncovered').length} uncovered`,
		`${of('equivalent').length} equivalent`
	];
	const seconds = Math.round((Date.now() - started) / 1000);
	console.log(`\n${mutants.length} mutants: ${counts.join(', ')} (${seconds}s)`);
}
for (const m of of('equivalent')) show(`  equivalent (${EQUIVALENT[m.key]}) `, m);
for (const m of of('survived')) show('  survived  ', m);
for (const m of of('uncovered')) show('  uncovered ', m);
for (const key of rotten)
	console.log(`  stale ${key}: killed or gone, delete it from scripts/mutation/equivalent.ts`);
process.exit(failing.length + rotten.length > 0 ? 1 : 0);
