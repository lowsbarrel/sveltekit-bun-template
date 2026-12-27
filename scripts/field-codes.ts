import ts from 'typescript';
import { isFieldCode } from '@template/errors/app-error';
import { each, lineOf, parse, unwrap } from './lib/ast';
import type { Ctx } from './lib/context';
import type { Violation } from './lib/report';

const SCHEMAS = /^packages\/core\/src\/(.+\/)?validation\.ts$/;
const MESSAGE_KEY = /^(message|error)$/;
// Where each zod method takes its message.
const MESSAGE_AT: Record<string, number> = {
	string: 0,
	number: 0,
	boolean: 0,
	date: 0,
	int: 0,
	email: 0,
	url: 0,
	uuid: 0,
	nonempty: 0,
	positive: 0,
	nonnegative: 0,
	addIssue: 0,
	refine: 1,
	regex: 1,
	startsWith: 1,
	endsWith: 1,
	includes: 1,
	min: 1,
	max: 1,
	length: 1,
	size: 1,
	gt: 1,
	gte: 1,
	lt: 1,
	lte: 1,
	multipleOf: 1
};

function isText(expr: ts.Expression): boolean {
	const e = unwrap(expr);
	return ts.isConditionalExpression(e)
		? isText(e.whenTrue) || isText(e.whenFalse)
		: ts.isStringLiteralLike(e) || ts.isTemplateExpression(e);
}

function isCode(expr: ts.Expression): boolean {
	const e = unwrap(expr);
	if (ts.isConditionalExpression(e)) return isCode(e.whenTrue) && isCode(e.whenFalse);
	if (ts.isStringLiteralLike(e)) return isFieldCode(e.text);
	if (!ts.isTemplateExpression(e)) return false;
	const [span, ...more] = e.templateSpans;
	return more.length === 0 && span?.literal.text === '' && isFieldCode(`${e.head.text}0`);
}

export function fieldCodeProblems(code: string): { line: number; msg: string }[] {
	const p = parse(code);
	const found: { line: number; msg: string }[] = [];
	const report = (node: ts.Node, msg: string) => found.push({ line: lineOf(p, node), msg });
	const check = (message: ts.Expression | undefined) => {
		if (message !== undefined && isText(message) && !isCode(message))
			report(
				message,
				`zod message ${message.getText(p.sf)} is not a FieldCode: use one from packages/errors/src/app-error.ts`
			);
	};
	each(p.sf, (node) => {
		if (ts.isPropertyAssignment(node) && MESSAGE_KEY.test(node.name.getText(p.sf)))
			check(node.initializer);
		if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return;
		const method = node.expression.name.text;
		const at = Object.hasOwn(MESSAGE_AT, method) ? MESSAGE_AT[method] : undefined;
		if (at !== undefined) check(node.arguments[at]);
		if (method === 'refine' && node.arguments.length < 2)
			report(node, 'refine without a message: pass a FieldCode');
		const [issue] = node.arguments;
		if (
			method === 'addIssue' &&
			issue !== undefined &&
			ts.isObjectLiteralExpression(issue) &&
			!issue.properties.some((prop) => prop.name?.getText(p.sf) === 'message')
		)
			report(node, 'addIssue without a message: pass a FieldCode');
	});
	return found;
}

export function fieldCodesRule(ctx: Ctx): Violation[] {
	return ctx.files.list
		.filter((file) => SCHEMAS.test(file))
		.flatMap((file) =>
			fieldCodeProblems(ctx.files.read(file)).map((problem) => ({ file, ...problem }))
		);
}
