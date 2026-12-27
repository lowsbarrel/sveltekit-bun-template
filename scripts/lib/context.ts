import type ts from 'typescript';
import { index, ROOT, type Files } from './files';
import { cachedFindings, type Finding } from './program';
import type { Violation } from './report';

export interface Ctx {
	root: string;
	files: Files;
	typed(
		ruleFile: string,
		paths: readonly string[],
		check: (program: ts.Program, sf: ts.SourceFile, path: string) => Finding[]
	): Finding[];
}

export type Rule = (ctx: Ctx) => Violation[];

export function context(root = ROOT, staged = false): Ctx {
	const files = index(root, staged);
	return {
		root,
		files,
		typed: (ruleFile, paths, check) => cachedFindings(files, ruleFile, paths, check)
	};
}
