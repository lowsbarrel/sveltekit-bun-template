import { expect, it } from 'vitest';
import { applied, mutantsOf } from './mutants';

const mutated = (code: string) =>
	mutantsOf('x.ts', code).map(
		(m) => `${m.operator} ${applied(code, m).split('\n')[m.line - 1]?.trim()}`
	);

it('drops or inverts a guard, and never adds the same mutant twice', () => {
	expect(mutated("if (!row) throw new AppError('not_found', 'gone');")).toEqual([
		"drop-guard if (false) throw new AppError('not_found', 'gone');",
		"invert-guard if (!(!row)) throw new AppError('not_found', 'gone');"
	]);
	expect(mutated('if (n > 3) { log(); throw error; }')).toEqual([
		'drop-guard if (false) { log(); throw error; }',
		'invert-guard if (!(n > 3)) { log(); throw error; }',
		'move-boundary if (((n) >= (3))) { log(); throw error; }'
	]);
	expect(mutated("if (a) { log(); throw new AppError('invalid', 'no'); }")).toContain(
		'drop-throw if (a) { log(); ; }'
	);
	expect(mutated('if (row) return row;')).toEqual([]);
});

it('drops checks called for their refusal, and errors thrown outside a guard', () => {
	expect(mutated('requireOwner(a);')).toEqual(['drop-check ;']);
	expect(mutated('await ports.assertOpen(a);')).toEqual(['drop-check ;']);
	expect(mutated('assert(a);')).toEqual(['drop-check ;']);
	expect(mutated('const owner = requireOwner(a); required(a); save(a);')).toEqual([]);
	expect(mutated('throw new FieldError(fields);')).toEqual(['drop-throw ;']);
	expect(mutated('throw cause;')).toEqual([]);
});

it('swaps comparisons, logic, booleans and sums, but not text or types', () => {
	expect(mutated('f(a === b);')).toEqual(['flip-comparison f(((a) !== (b)));']);
	expect(mutated('f(a <= b);')).toEqual([
		'flip-comparison f(((a) > (b)));',
		'move-boundary f(((a) < (b)));'
	]);
	expect(mutated('f(a && b && c);')).toEqual([
		'swap-logical f(((a && b) || (c)));',
		'swap-logical f(((a) || (b)) && c);'
	]);
	expect(mutated('n += a * 2;')).toEqual([
		'swap-arithmetic ((n) -= (a * 2));',
		'swap-arithmetic n += ((a) / (2));'
	]);
	expect(mutated('f({ strict: true });')).toEqual(['flip-boolean f({ strict: false });']);
	expect(mutated("const text = 'a' + b + `c`;")).toEqual([]);
	expect(mutated('type Done = { ok: true } | false; let done: true;')).toEqual([]);
});

it('keys survive edits elsewhere in the file and stay unique', () => {
	const keys = (code: string) => mutantsOf('x.ts', code).map((m) => m.key);
	const twice = 'function g(a) {\n\trequireOwner(a);\n\trequireOwner(a);\n}';
	expect(keys(twice)).toEqual([
		'x.ts drop-check g: requireOwner(a);',
		'x.ts drop-check g: requireOwner(a); #2'
	]);
	expect(keys(`\n\n${twice}`)).toEqual(keys(twice));
});
