import { expect, it } from 'vitest';
import { fieldCodeProblems, fieldCodesRule } from './field-codes';
import { tempRepo } from './lib/temp-repo';

const lines = (code: string) => fieldCodeProblems(code).map(({ line }) => line);

it('accepts codes, bounded codes and code templates', () => {
	expect(
		lines(`z.string('required').max(80, 'too_long:80').refine(ok, 'format');
z.object({}).refine(ok, { message: \`max:\${LIMIT}\`, path: ['x'] });
ctx.addIssue({ code: 'custom', message: a ? 'taken' : 'required' });
const row = z.object({ message: z.string(), error: z.string().trim() });
z.object({}).refine(ok, { error: 'choice', path: ['x'] });
const LIMIT = Math.max(1, wide ? 80 : 40);
z.enum(['use', 'any']).default('use');`)
	).toEqual([]);
});

it('flags English messages, unknown codes and refinements without one', () => {
	expect(
		lines(`z.string().regex(/a/, 'use lowercase');
z.object({}).refine(ok, { message: 'must not precede the start' });
z.string().refine(ok);
ctx.addIssue({ code: 'custom', path: ['x'] });
ctx.addIssue({ code: 'custom', message: \`duplicate \${id}\` });
z.string().refine(ok, 'invalid');
z.object({}).refine(ok, { error: a ? 'taken' : 'already used' });
z.string().max(80, 'too_long');
z.email('not an address');`)
	).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

it('checks the schemas of the core, wherever a feature nests them, and nothing else', () => {
	const bad = "import { z } from 'zod';\nexport const s = z.string().refine(ok, 'invalid');";
	const ctx = tempRepo({
		'packages/core/src/orders/validation.ts': bad,
		'packages/core/src/orders/lines/validation.ts': bad,
		'packages/core/src/notes/validation.ts': bad.replace('invalid', 'format'),
		'packages/core/src/orders/validation.spec.ts': bad,
		'packages/adapters/src/orders/client.ts': bad
	});
	expect(
		fieldCodesRule(ctx)
			.map(({ file, line }) => `${file}:${line}`)
			.toSorted()
	).toEqual([
		'packages/core/src/orders/lines/validation.ts:2',
		'packages/core/src/orders/validation.ts:2'
	]);
});
