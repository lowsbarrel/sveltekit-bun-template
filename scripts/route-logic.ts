import ts from 'typescript';
import { each, importOf, lineOf, parse, unwrap, type Parsed } from './lib/ast';
import type { Ctx } from './lib/context';
import { allowList, type AllowList, type Violation } from './lib/report';

const ROUTE = /^apps\/[^/]+\/src\/routes\//;
const ENTRY = /\/\+(page\.server|layout\.server|server)\.ts$/;
const METHODS = /^(GET|POST|PUT|PATCH|DELETE)$/;
const ADAPTER_IMPORT = /(?:from|import)\s*\(?\s*['"]@template\/adapters\//;
const USE_CASE = /^@template\/core\/(?!.*\/(domain|ports|validation|testing)(\.js)?$)/;
// Any other name counts as a write, so a new verb is checked until it is listed here.
const READ = /^(get|list|find|search|count|check|read|load|is|has|can|preview|describe)(?![a-z])/;
const LOOP_CALLBACK = /^(map|flatMap|forEach|reduce|filter|some|every)$/;

const ALLOWED = allowList('scripts/route-logic.ts', 'route-logic', {});

interface Handler {
	name: string;
	node: ts.Node;
}

function handlers(sf: ts.SourceFile): Handler[] {
	const exported = sf.statements.filter(
		(statement) =>
			ts.canHaveModifiers(statement) &&
			ts.getModifiers(statement)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
	);
	return exported.flatMap((statement): Handler[] => {
		if (ts.isFunctionDeclaration(statement) && statement.name && METHODS.test(statement.name.text))
			return [{ name: statement.name.text, node: statement }];
		if (!ts.isVariableStatement(statement)) return [];
		return statement.declarationList.declarations.flatMap((decl): Handler[] => {
			if (!ts.isIdentifier(decl.name) || decl.initializer === undefined) return [];
			if (METHODS.test(decl.name.text)) return [{ name: decl.name.text, node: decl.initializer }];
			const actions = unwrap(decl.initializer);
			if (decl.name.text !== 'actions' || !ts.isObjectLiteralExpression(actions)) return [];
			return actions.properties.flatMap((prop) =>
				prop.name === undefined ? [] : [{ name: `actions.${prop.name.getText(sf)}`, node: prop }]
			);
		});
	});
}

function inLoop(call: ts.Node, root: ts.Node): boolean {
	for (let node = call.parent; node !== root && !ts.isSourceFile(node); node = node.parent) {
		if (ts.isIterationStatement(node, false)) return true;
		if (!ts.isFunctionLike(node) || !ts.isCallExpression(node.parent)) continue;
		const callee = node.parent.expression;
		if (ts.isPropertyAccessExpression(callee) && LOOP_CALLBACK.test(callee.name.text)) return true;
	}
	return false;
}

const within = (node: ts.Node, outer: ts.Node | undefined) =>
	outer !== undefined && node.pos >= outer.pos && node.end <= outer.end;

const returns = (arm: ts.Statement) => {
	const last = ts.isBlock(arm) ? arm.statements.at(-1) : arm;
	return last !== undefined && (ts.isReturnStatement(last) || ts.isThrowStatement(last));
};

// Writes on different arms of one branch, or behind an arm that returns, never run together.
function exclusive(a: ts.Node, b: ts.Node): boolean {
	for (let node = a.parent; !ts.isSourceFile(node); node = node.parent) {
		if (ts.isIfStatement(node) && within(a, node.thenStatement)) {
			if (within(b, node.elseStatement)) return true;
			if (!within(b, node) && b.pos >= node.end && returns(node.thenStatement)) return true;
		}
		if (
			ts.isConditionalExpression(node) &&
			((within(a, node.whenTrue) && within(b, node.whenFalse)) ||
				(within(a, node.whenFalse) && within(b, node.whenTrue)))
		)
			return true;
		if (within(b, node)) return false;
	}
	return false;
}

function handlerProblems(p: Parsed, handler: Handler): { line: number; msg: string }[] {
	const writes: { node: ts.Node; name: string }[] = [];
	each(handler.node, (node) => {
		if (!ts.isCallExpression(node) || !ts.isIdentifier(node.expression)) return;
		const from = importOf(p, node.expression);
		if (from && USE_CASE.test(from.module) && !READ.test(from.name))
			writes.push({ node, name: from.name });
	});
	const found = writes
		.filter(({ node }) => inLoop(node, handler.node))
		.map(({ node, name }) => ({
			line: lineOf(p, node),
			msg: `${handler.name} calls ${name} in a loop: one request runs unbounded writes, each on its own. Move the loop into one use case with a capped list`
		}));
	const together = writes.some((a, i) =>
		writes.slice(i + 1).some((b) => !exclusive(a.node, b.node) && !exclusive(b.node, a.node))
	);
	if (together)
		found.push({
			line: lineOf(p, handler.node),
			msg: `${handler.name} runs ${writes.length} writes (${writes.map((w) => w.name).join(', ')}): a failure after the first leaves a partial change. Make them one use case, or give a use case that only reads a name such as get, list or find`
		});
	return found;
}

function adapterImports(code: string): { line: number; msg: string }[] {
	const at = code.search(ADAPTER_IMPORT);
	return at < 0
		? []
		: [
				{
					line: code.slice(0, at).split('\n').length,
					msg: 'a route imports an adapter: take the port from the container, which builds it in lib/server/container.ts'
				}
			];
}

export function routeLogicRule(ctx: Ctx, allowed: AllowList = ALLOWED): Violation[] {
	return ctx.files
		.sources('apps', '.ts', '.svelte')
		.filter((file) => ROUTE.test(file))
		.flatMap((file) => {
			const code = ctx.files.read(file);
			const found = adapterImports(code);
			if (ENTRY.test(file)) {
				const p = parse(code);
				for (const handler of handlers(p.sf)) {
					const problems = handlerProblems(p, handler);
					if (problems.length > 0 && !allowed.has(`${file}#${handler.name}`))
						found.push(...problems);
				}
			}
			return found.map((problem) => ({ file, ...problem }));
		});
}
