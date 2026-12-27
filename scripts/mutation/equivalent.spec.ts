import { expect, it } from 'vitest';
import { stale } from './equivalent';

const LIST = {
	'a.ts drop-check f: requireOwner(actor);': 'proof',
	'a.ts drop-throw g: throw x;': 'proof',
	'a.ts drop-check gone: requireMember(actor);': 'proof',
	'b.ts drop-check h: requireOwner(actor);': 'proof'
};

it('flags listed keys that are killed or gone in a scanned file, ignoring files outside the run', () => {
	expect(
		stale(LIST, {
			files: new Set(['a.ts']),
			existing: new Set(['a.ts drop-check f: requireOwner(actor);', 'a.ts drop-throw g: throw x;']),
			killed: new Set(['a.ts drop-throw g: throw x;'])
		})
	).toEqual(['a.ts drop-throw g: throw x;', 'a.ts drop-check gone: requireMember(actor);']);
});

it('keeps an existing listed mutant the diff scope did not run', () => {
	expect(
		stale(LIST, {
			files: new Set(['b.ts']),
			existing: new Set(['b.ts drop-check h: requireOwner(actor);']),
			killed: new Set()
		})
	).toEqual([]);
});
