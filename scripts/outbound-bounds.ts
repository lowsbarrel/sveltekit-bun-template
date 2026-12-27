import ts from 'typescript';
import { declarationOf, each, importOf, lineOf, parse, unwrap, type Parsed } from './lib/ast';
import type { Ctx } from './lib/context';
import { isTest } from './lib/files';
import { allowList, type AllowList, type Violation } from './lib/report';

const HOMES = /^(?:packages\/(?!ui\/)[^/]+\/src|apps\/[^/]+\/src\/lib\/server)\//;
const GLOBAL_FETCH = /^(?:globalThis|Bun)\.fetch$/;
const SPAWN = /^(?:spawn|spawnSync|exec|execSync|execFile|execFileSync|fork)$/;
const SPAWN_MODULE = /^(?:bun|(?:node:)?child_process)$/;
const PARENT_ENV = /^(?:process|Bun)\.env$/;

const MESSAGES = {
	request: 'outbound request with no signal: pass one bounded by AbortSignal.timeout',
	fetch:
		'fetch handed on with no bound of its own: hand on a function that adds a signal to every request',
	spawn: 'child process with no deadline: pass timeout or signal',
	shell: 'the Bun shell takes no deadline: use Bun.spawn with a timeout',
	env: 'the child inherits every variable of its parent: pass only the keys it needs'
};
export type Unbounded = keyof typeof MESSAGES;

const ALLOWED = allowList('scripts/outbound-bounds.ts', 'outbound-bounds', {});

function isFetch(p: Parsed, expr: ts.Expression): boolean {
	const e = unwrap(expr);
	if (ts.isPropertyAccessExpression(e)) return GLOBAL_FETCH.test(e.getText(p.sf));
	if (!ts.isIdentifier(e)) return false;
	const decl = declarationOf(p, e);
	if (decl === undefined) return e.text === 'fetch';
	if (ts.isImportSpecifier(decl)) return importOf(p, e)?.name === 'fetch';
	return (
		ts.isVariableDeclaration(decl) && decl.initializer !== undefined && isFetch(p, decl.initializer)
	);
}

// A forwarded parameter is bounded by the caller, unless the caller is a library that was handed the function.
function bounded(
	p: Parsed,
	options: ts.Expression | undefined,
	keys: RegExp,
	forwarded = true
): boolean {
	if (options === undefined) return false;
	const e = unwrap(options);
	const next = (value: ts.Expression | undefined) => bounded(p, value, keys, forwarded);
	if (ts.isConditionalExpression(e)) return next(e.whenTrue) && next(e.whenFalse);
	if (ts.isIdentifier(e)) {
		const decl = declarationOf(p, e);
		if (decl === undefined) return false;
		if (ts.isParameter(decl)) return forwarded;
		return ts.isVariableDeclaration(decl) && next(decl.initializer);
	}
	if (!ts.isObjectLiteralExpression(e)) return false;
	return e.properties.some((prop) =>
		ts.isSpreadAssignment(prop) ? next(prop.expression) : keys.test(prop.name.getText(p.sf))
	);
}

const SIGNAL = /^signal$/;
const DEADLINE = /^(?:signal|timeout)$/;

const isServer = (literal: ts.Node) =>
	ts.isExportAssignment(literal.parent) ||
	(ts.isCallExpression(literal.parent) && literal.parent.expression.getText() === 'Bun.serve');

function functionOf(p: Parsed, value: ts.Node): ts.Node | undefined {
	if (ts.isFunctionLike(value)) return value;
	const decl = ts.isIdentifier(value) ? declarationOf(p, value) : undefined;
	if (decl === undefined || ts.isFunctionDeclaration(decl)) return decl;
	return ts.isVariableDeclaration(decl) && decl.initializer && ts.isFunctionLike(decl.initializer)
		? decl.initializer
		: undefined;
}

function handsOnFetch(p: Parsed, node: ts.Node): boolean {
	if (!ts.isObjectLiteralElementLike(node) || ts.isSpreadAssignment(node)) return false;
	if (!/^fetch(?:Fn)?$/.test(node.name.getText(p.sf)) || isServer(node.parent)) return false;
	const value = ts.isPropertyAssignment(node)
		? unwrap(node.initializer)
		: ts.isShorthandPropertyAssignment(node)
			? node.name
			: node;
	if (ts.isExpression(value) && isFetch(p, value)) return true;
	const body = functionOf(p, value);
	let found = false;
	if (body !== undefined)
		each(body, (inner) => {
			found ||=
				ts.isCallExpression(inner) &&
				isFetch(p, inner.expression) &&
				!bounded(p, inner.arguments[1], SIGNAL, false);
		});
	return found;
}

function isSpawn(p: Parsed, callee: ts.Expression): boolean {
	if (ts.isPropertyAccessExpression(callee))
		return callee.expression.getText(p.sf) === 'Bun' && SPAWN.test(callee.name.text);
	const from = ts.isIdentifier(callee) ? importOf(p, callee) : undefined;
	return from !== undefined && SPAWN_MODULE.test(from.module) && SPAWN.test(from.name);
}

function isShell(p: Parsed, tag: ts.Expression): boolean {
	const from = ts.isIdentifier(tag) ? importOf(p, tag) : undefined;
	return tag.getText(p.sf) === 'Bun.$' || (from?.module === 'bun' && from.name === '$');
}

function inheritsEnv(p: Parsed, node: ts.Node): boolean {
	if (!ts.isPropertyAssignment(node) || node.name.getText(p.sf) !== 'env') return false;
	const value = unwrap(node.initializer);
	const sources = ts.isObjectLiteralExpression(value)
		? value.properties.filter(ts.isSpreadAssignment).map((spread) => spread.expression)
		: [value];
	return sources.some((source) => PARENT_ENV.test(source.getText(p.sf)));
}

export function unboundedCalls(code: string): { line: number; kind: Unbounded }[] {
	const p = parse(code);
	const found: { line: number; kind: Unbounded }[] = [];
	each(p.sf, (node) => {
		const report = (kind: Unbounded) => found.push({ line: lineOf(p, node), kind });
		if (ts.isCallExpression(node)) {
			if (isFetch(p, node.expression) && !bounded(p, node.arguments[1], SIGNAL)) report('request');
			if (
				isSpawn(p, node.expression) &&
				!node.arguments.some((argument) => bounded(p, argument, DEADLINE))
			)
				report('spawn');
		}
		if (ts.isTaggedTemplateExpression(node) && isShell(p, node.tag)) report('shell');
		if (handsOnFetch(p, node)) report('fetch');
		if (inheritsEnv(p, node)) report('env');
	});
	return found;
}

export function outboundBoundsRule(ctx: Ctx, allowed: AllowList = ALLOWED): Violation[] {
	return ctx.files.list
		.filter((file) => HOMES.test(file) && file.endsWith('.ts') && !isTest(file))
		.flatMap((file) =>
			unboundedCalls(ctx.files.read(file))
				.filter(({ kind }) => !allowed.has(`${file}#${kind}`))
				.map(({ line, kind }) => ({ file, line, msg: MESSAGES[kind] }))
		);
}
