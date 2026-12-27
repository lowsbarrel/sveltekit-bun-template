import ts from 'typescript';
import { each } from './lib/ast';
import type { Ctx } from './lib/context';
import type { Finding } from './lib/program';
import { allowList, type AllowList, type Violation } from './lib/report';

const SCOPE = /^packages\/core\/src\/(.+\/)?service\.ts$/;
const PARSERS = /^(parse|safeParse|parseAsync|safeParseAsync)$/;

const ALLOWED = allowList('scripts/unknown-parsed.ts', 'unknown-parsed', {});
// A caught value is narrowed with instanceof, not parsed.
const CAUGHT = /^(error|cause)$/;

type Fn = ts.FunctionLikeDeclaration;

function exported(sf: ts.SourceFile): Fn[] {
	const out: Fn[] = [];
	const isExported = (node: ts.Node) =>
		ts.canHaveModifiers(node) &&
		(ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
	for (const s of sf.statements) {
		if (ts.isFunctionDeclaration(s) && s.body !== undefined && isExported(s)) out.push(s);
		if (ts.isVariableStatement(s) && isExported(s))
			for (const d of s.declarationList.declarations)
				if (
					d.initializer !== undefined &&
					(ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))
				)
					out.push(d.initializer);
	}
	return out;
}

const nameOf = (fn: Fn) =>
	fn.name !== undefined && ts.isIdentifier(fn.name)
		? fn.name.text
		: ts.isVariableDeclaration(fn.parent) && ts.isIdentifier(fn.parent.name)
			? fn.parent.name.text
			: '(anonymous)';

function calleeName(call: ts.CallExpression): string | undefined {
	const e = call.expression;
	if (ts.isIdentifier(e)) return e.text;
	if (ts.isPropertyAccessExpression(e)) return e.name.text;
	return undefined;
}

function checker(program: ts.Program) {
	const types = program.getTypeChecker();
	const memo = new Map<ts.ParameterDeclaration, boolean>();

	const parses = (fn: Fn, param: ts.ParameterDeclaration): boolean => {
		const known = memo.get(param);
		if (known !== undefined) return known;
		memo.set(param, false);
		// A local built from the parameter (a narrowed object, a merge) counts as the parameter.
		const tracked = new Set([types.getSymbolAtLocation(param.name)]);
		const mentions = (node: ts.Node): boolean =>
			(ts.isIdentifier(node) && tracked.has(types.getSymbolAtLocation(node))) ||
			(ts.forEachChild(node, (child) => mentions(child) || undefined) ?? false);
		let ok = false;
		const visit = (node: ts.Node) => {
			if (ok) return;
			if (
				ts.isVariableDeclaration(node) &&
				node.initializer !== undefined &&
				mentions(node.initializer)
			)
				tracked.add(types.getSymbolAtLocation(node.name));
			if (ts.isCallExpression(node)) {
				const index = node.arguments.findIndex(
					(arg) => ts.isIdentifier(arg) && tracked.has(types.getSymbolAtLocation(arg))
				);
				if (
					(PARSERS.test(calleeName(node) ?? '') && node.arguments.some(mentions)) ||
					(index >= 0 && forwards(node, index))
				) {
					ok = true;
					return;
				}
			}
			ts.forEachChild(node, visit);
		};
		if (fn.body !== undefined) visit(fn.body);
		memo.set(param, ok);
		return ok;
	};

	const forwards = (call: ts.CallExpression, index: number): boolean => {
		const decl = types.getResolvedSignature(call)?.getDeclaration();
		if (
			decl === undefined ||
			!ts.isFunctionLike(decl) ||
			!('body' in decl) ||
			decl.body === undefined
		)
			return false;
		const param = decl.parameters[index];
		if (param === undefined || param.dotDotDotToken !== undefined || !ts.isIdentifier(param.name))
			return false;
		if ((types.getTypeAtLocation(param).flags & ts.TypeFlags.Unknown) === 0) return false;
		return parses(decl, param);
	};

	const casts = (fn: Fn, param: ts.ParameterDeclaration): boolean => {
		const symbol = types.getSymbolAtLocation(param.name);
		let found = false;
		if (fn.body !== undefined)
			each(fn.body, (node) => {
				found ||=
					ts.isAsExpression(node) &&
					ts.isIdentifier(node.expression) &&
					types.getSymbolAtLocation(node.expression) === symbol;
			});
		return found;
	};

	return (sf: ts.SourceFile, path: string): Finding[] =>
		exported(sf).flatMap((fn) =>
			fn.parameters
				.filter(
					(p) =>
						ts.isIdentifier(p.name) &&
						p.type !== undefined &&
						p.type.kind === ts.SyntaxKind.UnknownKeyword &&
						!CAUGHT.test(p.name.text) &&
						(casts(fn, p) || !parses(fn, p))
				)
				.map((p) => {
					const key = `${path}#${nameOf(fn)}`;
					return {
						file: path,
						line: sf.getLineAndCharacterOfPosition(p.getStart(sf)).line + 1,
						key,
						msg: `${nameOf(fn)} takes ${p.name.getText(sf)}: unknown but never parses it, or casts it: pass it to parse(schema, input) first and read only the result`
					};
				})
		);
}

export function unknownParsedRule(ctx: Ctx, allowed: AllowList = ALLOWED): Violation[] {
	const paths = ctx.files.list.filter(
		(p) => SCOPE.test(p) && /:\s*unknown\b/.test(ctx.files.read(p))
	);
	return ctx
		.typed(import.meta.filename, paths, (program, sf, path) => checker(program)(sf, path))
		.filter((f) => !allowed.has(f.key))
		.map(({ file, line, msg }) => ({ file, line, msg }));
}
