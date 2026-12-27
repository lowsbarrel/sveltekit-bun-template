import ts from 'typescript';

export interface Parsed {
	sf: ts.SourceFile;
	checker: ts.TypeChecker;
}

const NAME = '/check.ts';
const parsed = new Map<string, Parsed>();

export function parse(code: string): Parsed {
	const known = parsed.get(code);
	if (known) return known;
	const sf = ts.createSourceFile(NAME, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
	const host: ts.CompilerHost = {
		getSourceFile: (name) => (name === NAME ? sf : undefined),
		getDefaultLibFileName: () => '/lib.d.ts',
		writeFile: () => undefined,
		getCurrentDirectory: () => '/',
		getCanonicalFileName: (name) => name,
		useCaseSensitiveFileNames: () => true,
		getNewLine: () => '\n',
		fileExists: (name) => name === NAME,
		readFile: () => undefined
	};
	const options = { noLib: true, noResolve: true, types: [] };
	const checker = ts.createProgram([NAME], options, host).getTypeChecker();
	const p = { sf, checker };
	parsed.set(code, p);
	return p;
}

export function each(node: ts.Node, fn: (node: ts.Node) => void): void {
	fn(node);
	ts.forEachChild(node, (child) => {
		each(child, fn);
	});
}

export const lineOf = (p: Parsed, node: ts.Node) =>
	p.sf.getLineAndCharacterOfPosition(node.getStart(p.sf)).line + 1;

export function unwrap(expr: ts.Expression): ts.Expression {
	let e = expr;
	while (
		ts.isAwaitExpression(e) ||
		ts.isParenthesizedExpression(e) ||
		ts.isAsExpression(e) ||
		ts.isSatisfiesExpression(e) ||
		ts.isNonNullExpression(e)
	)
		e = e.expression;
	return e;
}

export function declarationOf(p: Parsed, id: ts.Identifier): ts.Declaration | undefined {
	const symbol = ts.isShorthandPropertyAssignment(id.parent)
		? p.checker.getShorthandAssignmentValueSymbol(id.parent)
		: p.checker.getSymbolAtLocation(id);
	return symbol?.valueDeclaration ?? symbol?.declarations?.[0];
}

export function importOf(
	p: Parsed,
	id: ts.Identifier
): { module: string; name: string } | undefined {
	const decl = declarationOf(p, id);
	if (decl === undefined || !ts.isImportSpecifier(decl)) return undefined;
	const from = decl.parent.parent.parent.moduleSpecifier;
	return ts.isStringLiteral(from)
		? { module: from.text, name: (decl.propertyName ?? decl.name).text }
		: undefined;
}
