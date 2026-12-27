import { FIELD_TEXT } from './field-text';

export type AppErrorCode =
	| 'unauthorized'
	| 'forbidden'
	| 'not_found'
	| 'conflict'
	| 'invalid'
	| 'too_large'
	| 'rate_limited'
	| 'unavailable'
	| 'internal';

const STATUS: Record<AppErrorCode, number> = {
	unauthorized: 401,
	forbidden: 403,
	not_found: 404,
	conflict: 409,
	invalid: 400,
	too_large: 413,
	rate_limited: 429,
	unavailable: 503,
	internal: 500
};

export class AppError extends Error {
	override readonly name: string = 'AppError';
	readonly code: AppErrorCode;
	readonly status: number;

	constructor(code: AppErrorCode, message: string, options?: { cause?: unknown }) {
		super(message, options);
		this.code = code;
		this.status = STATUS[code];
	}
}

// Field values are codes the interface puts into words; the bounds carry their limit, e.g. `too_long:80`.
export type FieldCode =
	| 'required'
	| 'format'
	| 'email'
	| 'url'
	| 'date'
	| 'number'
	| 'integer'
	| 'boolean'
	| 'text'
	| 'list'
	| 'object'
	| 'choice'
	| 'unknown_key'
	| 'taken'
	| 'duplicate'
	| 'not_found'
	| 'too_large'
	| `too_short:${number}`
	| `too_long:${number}`
	| `too_few:${number}`
	| `too_many:${number}`
	| `min:${number}`
	| `max:${number}`
	| `more_than:${number}`
	| `less_than:${number}`
	| `step:${number}`;

type NameOf<C> = C extends `${infer N}:${number}` ? N : C;
type FieldName = NameOf<FieldCode>;

const TEXT: Record<FieldName, (bound: string) => string> = FIELD_TEXT;

const BOUNDED = /^(\w+):(-?\d+(?:\.\d+)?)$/;

// A bounded name's text takes its bound, so the arity says which form a code must have.
export function isFieldCode(value: string): value is FieldCode {
	const [, name = value, bound] = BOUNDED.exec(value) ?? [];
	const text = Object.hasOwn(TEXT, name) ? TEXT[name as FieldName] : undefined;
	return text !== undefined && (bound === undefined) === (text.length === 0);
}

function fieldText(code: FieldCode): string {
	const [name, bound = ''] = code.split(':');
	return TEXT[name as FieldName](bound);
}

export function fieldsText(fields: Record<string, FieldCode>): string {
	return Object.entries(fields)
		.map(([name, code]) => `${name} ${fieldText(code)}`)
		.join('; ');
}

export class FieldError extends AppError {
	override readonly name = 'FieldError';
	readonly fields: Record<string, FieldCode>;

	constructor(fields: Record<string, FieldCode>, options?: { cause?: unknown }) {
		super('invalid', fieldsText(fields), options);
		this.fields = fields;
	}
}
