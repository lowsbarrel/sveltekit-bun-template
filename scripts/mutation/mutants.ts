import ts from 'typescript';

type Operator =
	| 'drop-guard'
	| 'invert-guard'
	| 'drop-check'
	| 'drop-throw'
	| 'flip-comparison'
	| 'move-boundary'
	| 'flip-boolean'
	| 'swap-logical'
	| 'swap-arithmetic';

export interface Mutant {
	file: string;
	line: number;
	operator: Operator;
	key: string;
	start: number;
	end: number;
	replacement: string;
}

const CHECK = /^(?:require[A-Z]\w*|assert(?:[A-Z]\w*)?)$/;
const ERRORS = /^(?:AppError|FieldError)$/;
const SWAPS: Partial<Record<ts.SyntaxKind, [Operator, string][]>> = {
	[ts.SyntaxKind.EqualsEqualsToken]: [['flip-comparison', '!=']],
	[ts.SyntaxKind.ExclamationEqualsToken]: [['flip-comparison', '==']],
	[ts.SyntaxKind.EqualsEqualsEqualsToken]: [['flip-comparison', '!==']],
	[ts.SyntaxKind.ExclamationEqualsEqualsToken]: [['flip-comparison', '===']],
	[ts.SyntaxKind.LessThanToken]: [
		['flip-comparison', '>='],
		['move-boundary', '<=']
	],
	[ts.SyntaxKind.LessThanEqualsToken]: [
		['flip-comparison', '>'],
		['move-boundary', '<']
	],
	[ts.SyntaxKind.GreaterThanToken]: [
		['flip-comparison', '<='],
		['move-boundary', '>=']
	],
	[ts.SyntaxKind.GreaterThanEqualsToken]: [
		['flip-comparison', '<'],
		['move-boundary', '>']
	],
	[ts.SyntaxKind.AmpersandAmpersandToken]: [['swap-logical', '||']],
	[ts.SyntaxKind.BarBarToken]: [['swap-logical', '&&']],
	[ts.SyntaxKind.PlusToken]: [['swap-arithmetic', '-']],
	[ts.SyntaxKind.MinusToken]: [['swap-arithmetic', '+']],
	[ts.SyntaxKind.AsteriskToken]: [['swap-arithmetic', '/']],
	[ts.SyntaxKind.SlashToken]: [['swap-arithmetic', '*']],
	[ts.SyntaxKind.PercentToken]: [['swap-arithmetic', '*']],
	[ts.SyntaxKind.PlusEqualsToken]: [['swap-arithmetic', '-=']],
	[ts.SyntaxKind.MinusEqualsToken]: [['swap-arithmetic', '+=']],
	[ts.SyntaxKind.AsteriskEqualsToken]: [['swap-arithmetic', '/=']],
	[ts.SyntaxKind.SlashEqualsToken]: [['swap-arithmetic', '*=']]
};

function calledName(node: ts.Expression): string | undefined {
	const call = ts.isAwaitExpression(node) ? node.expression : node;
	if (!ts.isCallExpression(call)) return undefined;
	const { expression } = call;
	if (ts.isIdentifier(expression)) return expression.text;
	return ts.isPropertyAccessExpression(expression) ? expression.name.text : undefined;
}

const statementsOf = (body: ts.Statement): readonly ts.Statement[] =>
	ts.isBlock(body) ? body.statements : [body];

function isGuard(node: ts.Node): node is ts.IfStatement {
	if (!ts.isIfStatement(node)) return false;
	const last = statementsOf(node.thenStatement).at(-1);
	return last !== undefined && ts.isThrowStatement(last);
}

// Dropping the guard already drops a throw that stands alone in it: a second mutant would be the same.
function isAloneInGuard(node: ts.ThrowStatement): boolean {
	const owner = ts.isBlock(node.parent) ? node.parent.parent : node.parent;
	return (
		isGuard(owner) &&
		statementsOf(owner.thenStatement).length === 1 &&
		statementsOf(owner.thenStatement)[0] === node
	);
}

function raisesAppError({ expression }: ts.ThrowStatement): boolean {
	if (!ts.isNewExpression(expression)) return false;
	const { expression: type } = expression;
	return ts.isIdentifier(type) && ERRORS.test(type.text);
}

const isText = (node: ts.Expression): boolean =>
	ts.isStringLiteralLike(node) ||
	ts.isTemplateExpression(node) ||
	(ts.isParenthesizedExpression(node) && isText(node.expression)) ||
	(ts.isBinaryExpression(node) &&
		node.operatorToken.kind === ts.SyntaxKind.PlusToken &&
		(isText(node.left) || isText(node.right)));

type Point = [operator: Operator, target: ts.Node, replacement: string];

function swapsOf(node: ts.BinaryExpression): Point[] {
	const { left, operatorToken, parent, right } = node;
	const isGuardCondition = isGuard(parent) && parent.expression === node;
	return (SWAPS[operatorToken.kind] ?? []).flatMap(([operator, other]): Point[] => {
		if (operator === 'flip-comparison' && isGuardCondition) return [];
		if (operator === 'swap-arithmetic' && (isText(left) || isText(right))) return [];
		return [[operator, node, `((${left.getText()}) ${other} (${right.getText()}))`]];
	});
}

function pointsAt(node: ts.Node): Point[] {
	if (isGuard(node))
		return [
			['drop-guard', node.expression, 'false'],
			['invert-guard', node.expression, `!(${node.expression.getText()})`]
		];
	if (ts.isExpressionStatement(node))
		return CHECK.test(calledName(node.expression) ?? '') ? [['drop-check', node, ';']] : [];
	if (ts.isThrowStatement(node))
		return raisesAppError(node) && !isAloneInGuard(node) ? [['drop-throw', node, ';']] : [];
	if (ts.isBinaryExpression(node)) return swapsOf(node);
	if (node.kind === ts.SyntaxKind.TrueKeyword) return [['flip-boolean', node, 'false']];
	if (node.kind === ts.SyntaxKind.FalseKeyword) return [['flip-boolean', node, 'true']];
	return [];
}

type Named =
	ts.FunctionDeclaration | ts.MethodDeclaration | ts.VariableDeclaration | ts.PropertyAssignment;

function enclosing(node: ts.Node): string {
	const owner = ts.findAncestor(
		node.parent,
		(at): at is Named =>
			(ts.isFunctionDeclaration(at) && at.name !== undefined) ||
			ts.isMethodDeclaration(at) ||
			ts.isVariableDeclaration(at) ||
			ts.isPropertyAssignment(at)
	);
	return owner?.name?.getText() ?? '<module>';
}

// The key leaves out line numbers so a file edited mid-run still maps its mutants to the selected ids.
export function mutantsOf(file: string, code: string): Mutant[] {
	const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
	const found: Mutant[] = [];
	const seen = new Map<string, number>();
	const visit = (node: ts.Node): void => {
		if (ts.isTypeNode(node)) return;
		for (const [operator, target, replacement] of pointsAt(node)) {
			const text = target.getText(sf).replaceAll(/\s+/g, ' ').slice(0, 80);
			const base = `${file} ${operator} ${enclosing(target)}: ${text}`;
			const n = (seen.get(base) ?? 0) + 1;
			seen.set(base, n);
			const start = target.getStart(sf);
			found.push({
				file,
				line: sf.getLineAndCharacterOfPosition(start).line + 1,
				operator,
				key: n === 1 ? base : `${base} #${n}`,
				start,
				end: target.getEnd(),
				replacement
			});
		}
		ts.forEachChild(node, visit);
	};
	visit(sf);
	return found;
}

export const applied = (code: string, mutant: Mutant) =>
	code.slice(0, mutant.start) + mutant.replacement + code.slice(mutant.end);
