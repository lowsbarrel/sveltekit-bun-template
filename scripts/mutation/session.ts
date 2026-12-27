import { join } from 'node:path';
import { createVitest, type TestModule, type Vite } from 'vitest/node';
import { ROOT } from '../lib/files';
import { mutantsOf } from './mutants';
import { switched, type Numbered } from './switch';

export type Outcome = 'killed' | 'timed out' | 'survived' | 'uncovered';

const SETUP = join(import.meta.dirname, 'setup.ts');
const PATIENCE_MS = 10_000;

function switching(root: string, mutants: readonly Numbered[]): Vite.Plugin {
	const byPath = Map.groupBy(mutants, (m) => join(root, m.file));
	return {
		name: 'template-mutation',
		enforce: 'pre',
		transform(code, id) {
			const wanted = byPath.get(id.split('?')[0] ?? id);
			if (wanted?.[0] === undefined) return undefined;
			const ids = new Map(wanted.map((m) => [m.key, m.id]));
			const found = mutantsOf(wanted[0].file, code).flatMap((m) => {
				const n = ids.get(m.key);
				return n === undefined ? [] : [{ ...m, id: n }];
			});
			return { code: switched(code, found), map: null };
		}
	};
}

type Reach = Map<TestModule, Set<string>>;

function reachOf(modules: readonly TestModule[]): Map<number, Reach> {
	const reach = new Map<number, Reach>();
	const add = (id: number, module: TestModule, tests: readonly string[]) => {
		const byModule: Reach = reach.get(id) ?? new Map();
		byModule.set(module, new Set([...(byModule.get(module) ?? []), ...tests]));
		reach.set(id, byModule);
	};
	for (const module of modules) {
		const passed = [...module.children.allTests('passed')];
		const all = passed.map((t) => t.id);
		for (const id of module.meta().mutants ?? []) add(id, module, all);
		for (const test of passed)
			for (const id of test.meta().mutants ?? []) add(id, module, [test.id]);
	}
	return reach;
}

export async function mutate(
	mutants: readonly Numbered[],
	specs: ReadonlyMap<string, ReadonlySet<string>>,
	done: (m: Numbered, outcome: Outcome) => void,
	{ root = ROOT, patience = PATIENCE_MS } = {}
): Promise<void> {
	const wanted = new Set([...specs.values()].flatMap((s) => [...s]));
	const pathOf = ({ moduleId }: { moduleId: string }) => moduleId.slice(root.length + 1);
	let bail: Promise<void> | undefined;
	let bailing = false;
	const vitest = await createVitest(
		{
			root,
			project: ['node'],
			pool: 'forks',
			watch: false,
			// A cached transform would carry the mutant ids of an earlier run.
			fsModuleCache: false,
			maxWorkers: 4,
			reporters: [
				{
					onTestCaseResult: (test) => {
						if (bailing && bail === undefined && test.result().state === 'failed')
							bail = vitest.cancelCurrentRun('test-failure');
					}
				}
			]
		},
		{ plugins: [switching(root, mutants)] }
	);
	try {
		for (const p of vitest.projects) p.config.setupFiles.unshift(SETUP);
		const all = await vitest.globTestSpecifications();
		const runnable = all.filter((s) => wanted.has(pathOf(s)));
		const started = Date.now();
		vitest.provide('mutant', -1);
		const clean = await vitest.runTestSpecifications(runnable);
		const broken = clean.testModules.filter((module) => module.state() === 'failed').map(pathOf);
		if (broken.length > 0 || clean.unhandledErrors.length > 0)
			throw new Error(`specs fail without any mutant: ${broken.join(', ') || 'unhandled error'}`);
		const allowed = Math.max(patience, (Date.now() - started) * 3);
		const reach = reachOf(clean.testModules);
		const endless = new Set<number>();
		bailing = true;
		for (const m of mutants) {
			const targets = [...(reach.get(m.id) ?? [])]
				.filter(([module]) => specs.get(m.file)?.has(pathOf(module)))
				.map(([module, testIds]) =>
					module.project.createSpecification(module.moduleId, { testIds: [...testIds] })
				);
			if (targets.length === 0) {
				done(m, 'uncovered');
				continue;
			}
			vitest.provide('mutant', m.id);
			// An endless loop hears no cancel: only killing the workers, our child processes, ends the run.
			const deadline = setTimeout(() => {
				endless.add(m.id);
				Bun.spawnSync(['pkill', '-KILL', '-P', String(process.pid)]);
			}, allowed);
			const run = await vitest.runTestSpecifications(targets);
			clearTimeout(deadline);
			const bailed = bail !== undefined;
			await bail;
			bail = undefined;
			const failed =
				bailed ||
				run.unhandledErrors.length > 0 ||
				targets.some((s) => s.testModule?.state() === 'failed');
			done(m, endless.has(m.id) ? 'timed out' : failed ? 'killed' : 'survived');
		}
	} finally {
		await vitest.close();
	}
}
