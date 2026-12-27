import ts from 'typescript';
import { declarationOf, each, lineOf, parse, type Parsed } from './lib/ast';
import type { Ctx } from './lib/context';
import { allowList, type AllowList, type Violation } from './lib/report';

const SCOPE =
	/^(packages\/core\/src\/|apps\/[^/]+\/src\/(routes\/|lib\/server\/|hooks\.server\.ts$))/;
const CARRIERS = /^(ports|container|event|locals)$/;
// A body or schema parse that fails answers malformed input, not a failed adapter.
const PARSES = /^(json|text|formData|arrayBuffer|blob|parse|safeParse)$/;

const ALLOWED = allowList('scripts/silent-catch.ts', 'silent-catch', {});

function isLiteral(node: ts.Node): boolean {
	const e = ts.isParenthesizedExpression(node) ? node.expression : node;
	return (
		e.kind === ts.SyntaxKind.NullKeyword ||
		e.kind === ts.SyntaxKind.TrueKeyword ||
		e.kind === ts.SyntaxKind.FalseKeyword ||
		ts.isNumericLiteral(e) ||
		ts.isStringLiteralLike(e) ||
		ts.isVoidExpression(e) ||
		(ts.isIdentifier(e) && e.text === 'undefined') ||
		(ts.isArrayLiteralExpression(e) && e.elements.length === 0) ||
		(ts.isObjectLiteralExpression(e) && e.properties.length === 0)
	);
}

function silent(body: ts.Node): boolean {
	if (!ts.isBlock(body)) return isLiteral(body);
	const [only, ...rest] = body.statements;
	if (only === undefined) return true;
	return (
		rest.length === 0 &&
		ts.isReturnStatement(only) &&
		(only.expression === undefined || isLiteral(only.expression))
	);
}

function rootOf(expr: ts.Expression): ts.Identifier | undefined {
	let e = expr;
	while (
		ts.isPropertyAccessExpression(e) ||
		ts.isElementAccessExpression(e) ||
		ts.isCallExpression(e) ||
		ts.isNonNullExpression(e) ||
		ts.isParenthesizedExpression(e) ||
		ts.isAwaitExpression(e)
	)
		e = e.expression;
	return ts.isIdentifier(e) ? e : undefined;
}

function adapterCalls(p: Parsed) {
	const handles = new Map<ts.Declaration, boolean>();
	const declared = (id: ts.Identifier) => {
		let decl = declarationOf(p, id);
		while (decl !== undefined && ts.isBindingElement(decl)) decl = decl.parent.parent;
		return decl;
	};
	// A local bound to what an adapter returned (a connection, a stream) is an adapter too.
	const handle = (id: ts.Identifier): boolean => {
		const decl = declared(id);
		if (decl === undefined || !ts.isVariableDeclaration(decl)) return false;
		const known = handles.get(decl);
		if (known !== undefined) return known;
		handles.set(decl, false);
		const values = decl.initializer === undefined ? [] : [decl.initializer];
		if (decl.initializer === undefined)
			each(p.sf, (node) => {
				if (
					ts.isBinaryExpression(node) &&
					node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
					ts.isIdentifier(node.left) &&
					declarationOf(p, node.left) === decl
				)
					values.push(node.right);
			});
		const found = values.some((value) => culprit(value) !== undefined);
		handles.set(decl, found);
		return found;
	};
	function culprit(expr: ts.Node): ts.Node | undefined {
		if (ts.isIdentifier(expr)) return handle(expr) ? expr : undefined;
		let found: ts.Node | undefined;
		each(expr, (node) => {
			if (found !== undefined || !ts.isCallExpression(node)) return;
			const callee = node.expression;
			const root = ts.isPropertyAccessExpression(callee) ? rootOf(callee.expression) : undefined;
			const viaMember =
				root !== undefined &&
				ts.isPropertyAccessExpression(callee) &&
				!PARSES.test(callee.name.text) &&
				(CARRIERS.test(root.text) ||
					declared(root)?.kind === ts.SyntaxKind.Parameter ||
					handle(root));
			const viaArgument = node.arguments.some((arg) =>
				CARRIERS.test(rootOf(ts.isSpreadElement(arg) ? arg.expression : arg)?.text ?? '')
			);
			if (viaMember || viaArgument) found = callee;
		});
		return found;
	}
	const awaited = (block: ts.Block): ts.Node | undefined => {
		let found: ts.Node | undefined;
		const visit = (node: ts.Node) => {
			if (found !== undefined || ts.isFunctionLike(node)) return;
			if (ts.isAwaitExpression(node)) found = culprit(node.expression);
			if (found === undefined) ts.forEachChild(node, visit);
		};
		ts.forEachChild(block, visit);
		return found;
	};
	return { culprit, awaited };
}

export function silentCatches(code: string): { line: number; guard: string }[] {
	if (!code.includes('catch')) return [];
	const p = parse(code);
	const guards = adapterCalls(p);
	const found: { line: number; guard: string }[] = [];
	const report = (at: ts.Node, culprit: ts.Node | undefined) => {
		if (culprit !== undefined)
			found.push({ line: lineOf(p, at), guard: culprit.getText(p.sf).replaceAll(/\s+/g, '') });
	};
	each(p.sf, (node) => {
		if (ts.isTryStatement(node) && node.catchClause && silent(node.catchClause.block))
			report(node.catchClause, guards.awaited(node.tryBlock));
		if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return;
		const [handler] = node.arguments;
		if (node.expression.name.text !== 'catch' || handler === undefined) return;
		if ((ts.isArrowFunction(handler) || ts.isFunctionExpression(handler)) && silent(handler.body))
			report(node, guards.culprit(node.expression.expression));
	});
	return found;
}

export function silentCatchRule(ctx: Ctx, allowed: AllowList = ALLOWED): Violation[] {
	return ctx.files
		.sources('', '.ts')
		.filter((path) => SCOPE.test(path))
		.flatMap((path) =>
			silentCatches(ctx.files.read(path))
				.filter(({ guard }) => !allowed.has(`${path}#${guard}`))
				.map(({ line, guard }) => ({
					file: path,
					line,
					msg: `a failure of ${guard} is swallowed into a literal: log it as \`error\` (log.warn('x_failed', { error })) or let it throw`
				}))
		);
}
