import { expect, it } from 'vitest';
import { z } from 'zod';
import { FieldError, fieldsText, isFieldCode } from './app-error';
import { parse } from './parse';

function fieldsOf(schema: z.ZodType, input: unknown): Record<string, string> {
	try {
		parse(schema, input);
	} catch (error) {
		if (error instanceof FieldError) return error.fields;
		throw error;
	}
	throw new Error('expected parse to throw');
}

it('returns what the schema made of the input', () => {
	const schema = z.object({ name: z.string().trim(), seats: z.coerce.number().int() });
	expect(parse(schema, { name: ' acme ', seats: '3' })).toEqual({ name: 'acme', seats: 3 });
});

it('throws an invalid FieldError keyed by path, its message the fields in English', () => {
	const schema = z.object({ seats: z.number().min(1), plan: z.string().min(1) });
	expect(() => parse(schema, { seats: 0, plan: '' })).toThrow(
		expect.objectContaining({
			code: 'invalid',
			status: 400,
			message: 'seats must be at least 1; plan is required',
			fields: { seats: 'min:1', plan: 'required' }
		})
	);
});

it('maps every zod issue to a specific field code', () => {
	const schema = z.object({
		missing: z.string(),
		empty: z.string().min(1, 'a name is required'),
		none: z.array(z.string()).nonempty(),
		wrong: z.string(),
		count: z.number(),
		whole: z.int(),
		flag: z.boolean(),
		short: z.string().min(3),
		long: z.string().max(2),
		few: z.array(z.number()).min(2),
		many: z.array(z.number()).max(1),
		low: z.number().min(5),
		high: z.int().max(9),
		positive: z.number().positive(),
		below: z.number().lt(3),
		step: z.number().multipleOf(5),
		email: z.email(),
		url: z.url(),
		day: z.iso.date(),
		pattern: z.string().regex(/^x$/),
		choice: z.enum(['a']),
		either: z.union([z.literal(1), z.literal(2)]),
		branch: z.union([z.number(), z.string().max(2)]),
		kind: z.discriminatedUnion('k', [z.object({ k: z.literal('a') })]),
		strict: z.strictObject({}),
		english: z.string().refine((value) => value === 'x', 'must be x'),
		unique: z.string().refine((value) => value !== 'acme', 'taken'),
		repeated: z.string().refine((value) => value === 'x', 'duplicate')
	});
	expect(
		fieldsOf(schema, {
			empty: '',
			none: [],
			wrong: 4,
			count: 'x',
			whole: 1.5,
			flag: 'yes',
			short: 'ab',
			long: 'abc',
			few: [1],
			many: [1, 2],
			low: 1,
			high: 10,
			positive: 0,
			below: 3,
			step: 3,
			email: 'nope',
			url: 'nope',
			day: '2026-13-40',
			pattern: 'y',
			choice: 'b',
			either: 3,
			branch: 'abc',
			kind: { k: 'b' },
			strict: { extra: 1 },
			english: 'y',
			unique: 'acme',
			repeated: 'y'
		})
	).toEqual({
		missing: 'required',
		empty: 'required',
		none: 'required',
		wrong: 'text',
		count: 'number',
		whole: 'integer',
		flag: 'boolean',
		short: 'too_short:3',
		long: 'too_long:2',
		few: 'too_few:2',
		many: 'too_many:1',
		low: 'min:5',
		high: 'max:9',
		positive: 'more_than:0',
		below: 'less_than:3',
		step: 'step:5',
		email: 'email',
		url: 'url',
		day: 'date',
		pattern: 'format',
		choice: 'choice',
		either: 'choice',
		branch: 'too_long:2',
		'kind.k': 'choice',
		'strict.extra': 'unknown_key',
		english: 'format',
		unique: 'taken',
		repeated: 'duplicate'
	});
});

it('keys a nested issue by its dotted path and a root issue as input', () => {
	expect(
		fieldsOf(z.object({ api: z.object({ url: z.url() }) }), {
			api: { url: 'x' }
		})
	).toEqual({
		'api.url': 'url'
	});
	expect(fieldsOf(z.string(), 3)).toEqual({ input: 'text' });
	expect(fieldsOf(z.string(), undefined)).toEqual({ input: 'required' });
});

it('knows its codes, bounded ones only with their bound', () => {
	expect(['taken', 'too_long:80', 'min:-1.5', 'not_found'].every(isFieldCode)).toBe(true);
	expect(['invalid', 'too_long', 'taken:3', 'Check this value.'].some(isFieldCode)).toBe(false);
});

it('writes field codes as one English sentence', () => {
	expect(
		fieldsText({
			name: 'required',
			email: 'email',
			slug: 'taken',
			title: 'too_long:80',
			seats: 'min:1',
			parentId: 'not_found'
		})
	).toBe(
		'name is required; email must be an email address; slug is already taken; title is too long (maximum 80 characters); seats must be at least 1; parentId refers to something that does not exist'
	);
});

it('names what the matching branch of a union refuses, not the branch of another type', () => {
	const schema = z.object({ a: z.union([z.number(), z.string().min(3), z.email()]) });
	expect(fieldsOf(schema, { a: 'x' })).toEqual({ a: 'too_short:3' });
});
