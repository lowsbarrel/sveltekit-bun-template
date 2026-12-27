import { existsSync, readFileSync } from 'node:fs';
import {
	type Finding,
	type Node,
	findAttr,
	kid,
	kids,
	parents,
	parseSvelte,
	programs,
	staticValue,
	str,
	walk
} from './svelte-check/ast';
import { compileRules } from './svelte-check/compile';
import { unusedProps } from './svelte-check/props';
import { analyze } from './svelte-check/scope';
import { scriptRules } from './svelte-check/script';
import { staleReposts } from './svelte-check/stale-repost';
import { templateRules } from './svelte-check/template';
import { untrackedSeeds } from './svelte-check/untracked-seed';
import { index } from './lib/files';

const KIT_PAGE = /^apps\/[^/]+\/src\/routes\/(?:.+\/)?(\+(?:page|layout|error)\.svelte)$/;
const IGNORE = /^\s*check-svelte-ignore\s+(.+?)(?:\s+--\s.*)?\s*$/;

function read(text: string): Node | Error {
	try {
		return parseSvelte(text);
	} catch (error) {
		return error instanceof Error ? error : new Error(String(error));
	}
}

function parseOrReport(source: string, report: (f: Finding) => void): Node | null {
	const root = read(source);
	if (!(root instanceof Error)) return root;
	const style = /(<style[^>]*>)([\s\S]*?)<\/style>/.exec(source);
	const start = (style?.index ?? 0) + (style?.[1] ?? '').length;
	const body = style?.[2] ?? '';
	const blank = body.replace(/[^\n]/g, ' ');
	const retry = style && read(source.slice(0, start) + blank + source.slice(start + body.length));
	if (style && retry && !(retry instanceof Error)) {
		const message = `Error parsing style element. Error message: "${root.message}"`;
		report({ rule: 'valid-style-parse', start: style.index, end: style.index, message });
		return retry;
	}
	const position = 'position' in root ? root.position : undefined;
	const at = Array.isArray(position) ? Number(position[0]) : 0;
	report({ rule: 'valid-compile', start: at, end: at, message: root.message });
	return null;
}

function ignoredRanges(root: Node, source: string) {
	const ranges: { at: Pick<Node, 'start' | 'end'>; rules: string[]; start: number; end: number }[] =
		[];
	for (const program of programs(root))
		for (const m of source.slice(program.start, program.end).matchAll(/\/\/(.*)/g)) {
			const rules = IGNORE.exec(m[1] ?? '')?.[1];
			const at = { start: program.start + m.index, end: program.start + m.index + m[0].length };
			const target = kids(program, 'body').find((s) => s.start > at.end);
			if (rules && target)
				ranges.push({ at, rules: rules.split(/[\s,]+/), start: target.start, end: target.end });
		}
	walk(root, (n) => {
		const nodes = n.type === 'Fragment' ? kids(n, 'nodes') : [];
		for (const [i, comment] of nodes.entries()) {
			const rules = comment.type === 'Comment' && IGNORE.exec(str(comment, 'data') ?? '')?.[1];
			const target = nodes
				.slice(i + 1)
				.find((s) => s.type !== 'Comment' && (s.type !== 'Text' || str(s, 'data')?.trim()));
			if (rules && target)
				ranges.push({
					at: comment,
					rules: rules.split(/[\s,]+/),
					start: target.start,
					end: target.end
				});
		}
	});
	return ranges;
}

export function checkSvelte(file: string, source: string): Finding[] {
	const findings: Finding[] = [];
	const root = parseOrReport(source, (f) => findings.push(f));
	if (!root) return findings;
	const report = (rule: string, at: { start: number; end: number }, message: string) => {
		findings.push({ rule, start: at.start, end: at.end, message });
	};
	const parent = parents(root);
	for (const block of [kid(root, 'instance'), kid(root, 'module'), kid(root, 'css')]) {
		const lang = block && findAttr(block, 'lang', source);
		const value = lang ? staticValue(lang)?.toLowerCase() : null;
		if (block?.type === 'Script' && value !== 'ts')
			report('block-lang', block, 'The lang attribute of the <script> block should be "ts".');
		if (block && block.type !== 'Script' && value !== null && value !== 'css')
			report(
				'block-lang',
				block,
				`The lang attribute of the <style> block should be either omitted or "css".`
			);
	}
	const c = { source, root, parent, scope: analyze(root, source, parent), report };
	templateRules(c, /^apps\/[^/]+\/src\//.test(file));
	scriptRules(c, KIT_PAGE.exec(file)?.[1] ?? null);
	unusedProps(c);
	untrackedSeeds(c);
	staleReposts(c);
	compileRules(source, root, parent, report);
	const ranges = ignoredRanges(root, source);
	const used = new Set<string>();
	const kept = findings.filter((f) => {
		const hits = ranges.filter(
			(r) => r.rules.includes(f.rule) && r.start <= f.start && f.start < r.end
		);
		for (const r of hits) used.add(`${r.start}:${f.rule}`);
		return hits.length === 0;
	});
	for (const r of ranges)
		for (const rule of r.rules)
			if (!used.has(`${r.start}:${rule}`))
				report('unused-ignore', r.at, `check-svelte-ignore ${rule} suppresses nothing - delete it`);
	return [...kept, ...findings.filter((f) => f.rule === 'unused-ignore')].sort(
		(a, b) => a.start - b.start
	);
}

if (import.meta.main) {
	const args = process.argv.slice(2);
	const listed = args.length
		? args.filter((f) => f.endsWith('.svelte') && existsSync(f))
		: index().sources('', '.svelte');
	let errors = 0;
	for (const file of listed) {
		const source = readFileSync(file, 'utf8');
		const lineStarts = [0];
		for (const m of source.matchAll(/\n/g)) lineStarts.push(m.index + 1);
		for (const f of checkSvelte(file, source)) {
			const line = lineStarts.findLastIndex((s) => s <= f.start);
			const col = f.start - (lineStarts[line] ?? 0) + 1;
			console.error(
				`${file}:${line + 1}:${col}: ${f.message.replace(/\s*\n\s*/g, ' ')} [svelte/${f.rule}]`
			);
			errors++;
		}
	}
	const summary = `${listed.length} files, ${errors} errors`;
	if (errors) {
		console.error(`check-svelte: ${summary}`);
		process.exit(1);
	}
	console.log(`check-svelte: ok (${summary})`);
}
