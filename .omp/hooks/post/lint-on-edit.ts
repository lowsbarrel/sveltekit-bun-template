import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { isAbsolute, relative } from 'node:path';

const EDIT_TOOLS = new Set(['edit', 'write', 'ast_edit']);
const MAX_FILES = 8;
const DEADLINE_MS = 20_000;

const INVARIANTS: [RegExp, string[]][] = [
	[/\.(ts|svelte)$/, ['dashes', 'source-size']],
	[/^apps\/[^/]+\/src\/routes\//, ['route-logic', 'silent-catch']],
	[/^packages\/[^/]+\/src\//, ['silent-catch', 'feature-files', 'outbound-bounds']],
	[/\.(spec|test)\.ts$/, ['spec-mocks']]
];

let queue: Promise<unknown> = Promise.resolve();

async function findings(cmd: string[], files: string[], cwd: string, deadline: number) {
	const timeout = deadline - Date.now();
	if (timeout <= 0) return [];
	const [bin = '', ...args] = cmd;
	const output = await new Promise<string>((done) => {
		execFile(bin, args, { cwd, timeout }, (error, stdout, stderr) => {
			done(error ? `${stdout}\n${stderr}` : '');
		});
	});
	return output
		.split('\n')
		.map((line) => line.trim())
		.filter((line) => files.some((file) => line.includes(file)) && !line.startsWith('check'));
}

async function lint(files: string[], cwd: string) {
	const deadline = Date.now() + DEADLINE_MS;
	const scripts = files.filter((file) => file.endsWith('.ts'));
	const svelte = files.filter((file) => file.endsWith('.svelte'));
	const rules = new Set(
		INVARIANTS.flatMap(([where, names]) => (files.some((file) => where.test(file)) ? names : []))
	);
	const commands = [
		...(scripts.length > 0 ? [['bunx', '--bun', 'oxlint', '--format=unix', ...scripts]] : []),
		...(svelte.length > 0 ? [['bun', 'scripts/check-svelte.ts', ...svelte]] : []),
		['bun', 'scripts/check-invariants.ts', ...rules, ...files]
	];
	const lines: string[] = [];
	for (const cmd of commands) lines.push(...(await findings(cmd, files, cwd, deadline)));
	return [...new Set(lines)].join('\n');
}

function touched(input: Record<string, unknown>, cwd: string) {
	const { path, paths, input: patch } = input;
	const listed: unknown[] = Array.isArray(paths) ? paths : [];
	const patched =
		typeof patch === 'string'
			? [...patch.matchAll(/^\[(.+)#[0-9A-F]{4}\]\s*$/gim)].map(([, name]) => name)
			: [];
	const named = [path, ...listed, ...patched]
		.filter((name): name is string => typeof name === 'string')
		.map((name) => (isAbsolute(name) ? relative(cwd, name) : name));
	return [...new Set(named)].filter(
		(name) => /\.(ts|svelte)$/.test(name) && !name.startsWith('..') && existsSync(`${cwd}/${name}`)
	);
}

interface ToolResult {
	toolName: string;
	isError: boolean;
	input?: Record<string, unknown>;
}

interface Host {
	on(
		event: 'tool_result',
		handler: (
			event: ToolResult,
			ctx: { cwd: string }
		) => Promise<{ additionalContext: string } | undefined>
	): void;
}

export default function lintOnEdit(host: Host) {
	host.on('tool_result', async (event, ctx) => {
		if (event.isError || !EDIT_TOOLS.has(event.toolName)) return undefined;
		const files = touched(event.input ?? {}, ctx.cwd);
		if (files.length === 0 || files.length > MAX_FILES) return undefined;
		const result = queue.then(() => lint(files, ctx.cwd)).catch(() => '');
		queue = result;
		const found = await result;
		return found
			? { additionalContext: `Lint findings after this edit, fix them:\n${found}` }
			: undefined;
	});
}
