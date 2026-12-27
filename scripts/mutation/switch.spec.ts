import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { applied, mutantsOf } from './mutants';
import { PROBE, switched } from './switch';

const CODE = `
function f(actor, row, days) {
	requireOwner(actor);
	if (!row) throw new AppError('not_found', 'gone');
	if (days > 30) {
		log.push('late');
		throw new AppError('invalid', 'late');
	}
	const total = days * 2 + 1;
	return [days < 3 || days === 5, row && total, { strict: true }];
}`;
const MUTANTS = mutantsOf('x.ts', CODE).map((m, id) => ({ ...m, id }));
// The prelude is TypeScript on the first line; the sandbox below stands in for it.
const SWITCHED = switched(CODE, MUTANTS).replace(/^.*\n/, '\n');

class AppError extends Error {}

function run(code: string, row: boolean, days: number, active = -1) {
	const log: string[] = [];
	const reached = new Set<number>();
	const sandbox = {
		[PROBE]: (id: number) => {
			reached.add(id);
			return id === active;
		},
		AppError,
		log,
		requireOwner: () => log.push('check')
	};
	try {
		log.push(JSON.stringify(runInNewContext(`${code}\nf({}, ${row}, ${days})`, sandbox)));
	} catch (error) {
		log.push(error instanceof Error ? error.message : 'thrown');
	}
	return { log, reached };
}

it('switches every operator on, alone, exactly like the mutated source', () => {
	expect(new Set(MUTANTS.map((m) => m.operator)).size).toBe(9);
	for (const row of [true, false])
		for (const days of [3, 5, 30, 31]) {
			expect(run(SWITCHED, row, days).log).toEqual(run(CODE, row, days).log);
			for (const m of MUTANTS)
				expect(run(SWITCHED, row, days, m.id).log).toEqual(run(applied(CODE, m), row, days).log);
		}
});

it('records only the mutants a run reaches', () => {
	const operators = [...run(SWITCHED, false, 5).reached].map((id) => MUTANTS[id]?.operator);
	expect(operators).toEqual(['drop-check', 'drop-guard', 'invert-guard']);
});

it('keeps the line numbers of the source', () => {
	expect(switched(CODE, MUTANTS).split('\n')).toHaveLength(CODE.split('\n').length);
});
