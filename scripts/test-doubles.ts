import ts from 'typescript';
import { each, lineOf, parse } from './lib/ast';
import type { Ctx } from './lib/context';
import { isTest } from './lib/files';
import type { Violation } from './lib/report';

const MOCK = /\bvi\.(?:mock|doMock)\(/;
const OURS = /^(?:\.|#lib\/|@template\/)/;
// The composition root is where an app swaps its adapters, so a route spec may replace it.
const SEAM = /^#lib\/server\/container(?:\.js)?$/;

function mockedModule(call: ts.CallExpression): string | undefined {
	const [first] = call.arguments;
	const path =
		first !== undefined &&
		ts.isCallExpression(first) &&
		first.expression.kind === ts.SyntaxKind.ImportKeyword
			? first.arguments[0]
			: first;
	return path !== undefined && ts.isStringLiteralLike(path) ? path.text : undefined;
}

export function specMocksRule(ctx: Ctx): Violation[] {
	return ctx.files.list
		.filter((file) => isTest(file) && file.endsWith('.ts') && MOCK.test(ctx.files.read(file)))
		.flatMap((file) => {
			const p = parse(ctx.files.read(file));
			const found: Violation[] = [];
			each(p.sf, (node) => {
				if (!ts.isCallExpression(node) || !MOCK.test(`${node.expression.getText(p.sf)}(`)) return;
				const module = mockedModule(node);
				if (module === undefined || !OURS.test(module) || SEAM.test(module)) return;
				found.push({
					file,
					line: lineOf(p, node),
					msg: `vi.mock replaces our own '${module}': pass a fake port from testing.ts to the real code, or the spec proves nothing about it`
				});
			});
			return found;
		});
}
