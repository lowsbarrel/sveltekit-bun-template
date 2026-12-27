import type { z } from 'zod';
import { FieldError, isFieldCode, type FieldCode } from './app-error';

const COUNTED = new Set(['array', 'set']);
const TYPE_CODES: Record<string, FieldCode> = {
	string: 'text',
	template_literal: 'text',
	number: 'number',
	bigint: 'number',
	nan: 'number',
	int: 'integer',
	boolean: 'boolean',
	date: 'date',
	Date: 'date',
	array: 'list',
	tuple: 'list',
	set: 'list',
	object: 'object',
	record: 'object',
	map: 'object',
	never: 'unknown_key',
	undefined: 'unknown_key',
	void: 'unknown_key'
};
const FORMAT_CODES: Record<string, FieldCode> = {
	email: 'email',
	url: 'url',
	date: 'date',
	datetime: 'date'
};

const bound = (value: number | bigint) => Number(value);

// The branch that got past the type check says what is actually wrong with the value.
const unionBranch = (issue: z.core.$ZodIssueInvalidUnion) =>
	(issue.errors.find((issues) => issues[0] && issues[0].code !== 'invalid_type') ??
		issue.errors[0])?.[0];

function located(issue: z.core.$ZodIssue): z.core.$ZodIssue {
	const inner = issue.code === 'invalid_union' ? unionBranch(issue) : undefined;
	const deepest = inner && located(inner);
	if (!deepest?.path.length) return issue;
	return { ...deepest, path: [...issue.path, ...deepest.path] };
}

function fieldCode(issue: z.core.$ZodIssue): FieldCode {
	if (isFieldCode(issue.message)) return issue.message;
	switch (issue.code) {
		case 'custom':
			return 'format';
		case 'invalid_type':
			return issue.input == null ? 'required' : (TYPE_CODES[issue.expected] ?? 'format');
		case 'too_small':
			if (issue.origin === 'file') return 'required';
			if (issue.origin === 'string')
				return issue.minimum === 1 ? 'required' : `too_short:${bound(issue.minimum)}`;
			if (COUNTED.has(issue.origin))
				return issue.minimum === 1 ? 'required' : `too_few:${bound(issue.minimum)}`;
			return issue.inclusive === false
				? `more_than:${bound(issue.minimum)}`
				: `min:${bound(issue.minimum)}`;
		case 'too_big':
			if (issue.origin === 'file') return 'too_large';
			if (issue.origin === 'string') return `too_long:${bound(issue.maximum)}`;
			if (COUNTED.has(issue.origin)) return `too_many:${bound(issue.maximum)}`;
			return issue.inclusive === false
				? `less_than:${bound(issue.maximum)}`
				: `max:${bound(issue.maximum)}`;
		case 'invalid_format':
			return FORMAT_CODES[issue.format] ?? 'format';
		case 'not_multiple_of':
			return `step:${bound(issue.divisor)}`;
		case 'invalid_value':
			return 'choice';
		case 'unrecognized_keys':
			return 'unknown_key';
		case 'invalid_union': {
			const branch = unionBranch(issue);
			return branch ? fieldCode(branch) : 'choice';
		}
		default:
			return issue.issues[0] ? fieldCode(issue.issues[0]) : 'format';
	}
}

// Each failing path keeps its first issue; `key` folds a path onto the form field that shows it.
export function parse<T extends z.ZodType>(
	schema: T,
	input: unknown,
	key: (path: PropertyKey[]) => string = (path) => path.join('.') || 'input'
): z.infer<T> {
	const result = schema.safeParse(input, { reportInput: true });
	if (result.success) return result.data;
	const fields: Record<string, FieldCode> = {};
	for (const raw of result.error.issues) {
		const issue = located(raw);
		const paths =
			issue.code === 'unrecognized_keys'
				? issue.keys.map((name) => [...issue.path, name])
				: [issue.path];
		for (const path of paths) fields[key(path)] ??= fieldCode(issue);
	}
	throw new FieldError(fields);
}
