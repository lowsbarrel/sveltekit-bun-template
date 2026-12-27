import { expect, it } from 'vitest';
import { AllowList } from './lib/report';
import { tempRepo } from './lib/temp-repo';
import { unknownParsedRule } from './unknown-parsed';

const PARSE = 'export function parse(schema: unknown, input: unknown) { return input; }\n';
const SERVICE = 'packages/core/src/orders/service.ts';

const repo = (service: string) =>
	tempRepo({
		'packages/errors/src/parse.ts': PARSE,
		'packages/core/src/orders/checked.ts':
			"import { parse } from '@template/errors/parse';\nexport function checked(value: unknown) { return parse(null, value); }\n",
		[SERVICE]: service
	});

const UNPARSED = `import { parse } from '@template/errors/parse';
function keep(value: unknown) { return value; }
function stringly(value: string) { return value; }
export function a(ports: object, input: unknown) { return keep(input); }
export const b = (input: unknown) => String(input);
export function c(input: unknown) { return stringly(input as string); }
export function d(input: unknown) { stringly(input as string); return parse(null, input); }
`;

it('flags an exported use case that never parses its unknown input, or reads it through a cast', () => {
	expect(unknownParsedRule(repo(UNPARSED)).map((v) => v.line)).toEqual([4, 5, 6, 7]);
});

it('passes parse, safeParse, a merge parsed afterwards, a parsing helper and a caught error', () => {
	const ctx = repo(`import { parse } from '@template/errors/parse';
import { checked } from './checked';
declare const schema: { safeParse(value: unknown): unknown };
export function a(input: unknown) { return parse(schema, input); }
export function b(input: unknown) { return schema.safeParse(input); }
export function c(input: unknown) {
	const given = typeof input === 'object' && input !== null ? input : {};
	return parse(schema, { ...given, extra: 1 });
}
export const d = (ports: object, input: unknown) => checked(input);
export function e(error: unknown) { return error instanceof Error; }
export const f = (ports: object) => ports;
`);
	expect(unknownParsedRule(ctx)).toEqual([]);
});

it('honours an allow-list entry keyed by file and use case', () => {
	const allowed = new AllowList('x', 'unknown-parsed', { [`${SERVICE}#b`]: 'reason' });
	expect(unknownParsedRule(repo(UNPARSED), allowed).map((v) => v.line)).toEqual([4, 6, 7]);
});
