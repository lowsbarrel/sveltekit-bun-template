import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import ts from 'typescript';
import type { Files } from './files';
import type { Violation } from './report';
import { resolveImport } from './resolve';

// Every non-workspace module (zod, kit, ./$types, .svelte) is this one any stub, so no library .d.ts graph loads.
const STUB = '__template_stub__.d.ts';
const STUB_TEXT = 'declare const m: any;\nexport = m;\n';
const LIB_DIR = dirname(ts.getDefaultLibFilePath({}));
const OPTIONS: ts.CompilerOptions = {
	target: ts.ScriptTarget.ES2024,
	module: ts.ModuleKind.ESNext,
	moduleResolution: ts.ModuleResolutionKind.Bundler,
	lib: ['lib.es2024.d.ts', 'lib.dom.d.ts'],
	types: [],
	strict: true,
	skipLibCheck: true,
	noEmit: true,
	allowJs: false,
	esModuleInterop: true
};

const IMPORT = /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;

function workspaceImport(files: Files, from: string, spec: string): string | undefined {
	const hit = resolveImport(from, spec, files.has);
	return hit === undefined || hit.endsWith('.svelte') ? undefined : hit;
}

function buildProgram(files: Files, roots: readonly string[]): ts.Program {
	const root = files.root;
	const rel = (abs: string) => relative(root, abs).split(sep).join('/');
	const stubPath = join(root, STUB);
	const read = (abs: string): string | undefined => {
		if (abs === stubPath) return STUB_TEXT;
		if (abs.startsWith(LIB_DIR)) {
			try {
				return readFileSync(abs, 'utf8');
			} catch {
				return undefined;
			}
		}
		const path = rel(abs);
		return files.has(path) ? files.read(path) : undefined;
	};
	const host: ts.CompilerHost = {
		getSourceFile: (name, version) => {
			const text = read(name);
			return text === undefined ? undefined : ts.createSourceFile(name, text, version, false);
		},
		getDefaultLibFileName: (options) => ts.getDefaultLibFilePath(options),
		getDefaultLibLocation: () => LIB_DIR,
		writeFile: () => undefined,
		getCurrentDirectory: () => root,
		getCanonicalFileName: (name) => name,
		useCaseSensitiveFileNames: () => true,
		getNewLine: () => '\n',
		fileExists: (name) => read(name) !== undefined,
		readFile: read,
		resolveModuleNameLiterals: (literals, containing) =>
			literals.map((literal) => {
				const hit = workspaceImport(files, rel(containing), literal.text);
				return {
					resolvedModule: {
						resolvedFileName: hit === undefined ? stubPath : join(root, hit),
						extension: hit === undefined ? ts.Extension.Dts : ts.Extension.Ts,
						isExternalLibraryImport: hit === undefined
					}
				};
			})
	};
	return ts.createProgram(
		roots.map((path) => join(root, path)),
		OPTIONS,
		host
	);
}

function closureHashes(files: Files): (path: string) => string {
	const own = new Map<string, string>();
	const deps = new Map<string, string[]>();
	const ownHash = (path: string) => {
		let hash = own.get(path);
		if (hash === undefined) {
			hash = createHash('sha1').update(files.read(path)).digest('hex');
			own.set(path, hash);
		}
		return hash;
	};
	const direct = (path: string) => {
		let list = deps.get(path);
		if (list === undefined) {
			list = [];
			for (const [, spec] of files.read(path).matchAll(IMPORT)) {
				const hit = spec === undefined ? undefined : workspaceImport(files, path, spec);
				if (hit !== undefined) list.push(hit);
			}
			deps.set(path, list);
		}
		return list;
	};
	return (path) => {
		const seen = new Set<string>([path]);
		const queue = [path];
		for (let next = queue.pop(); next !== undefined; next = queue.pop())
			for (const dep of direct(next))
				if (!seen.has(dep)) {
					seen.add(dep);
					queue.push(dep);
				}
		const hash = createHash('sha1');
		for (const file of [...seen].toSorted()) hash.update(file).update(ownHash(file));
		return hash.digest('hex');
	};
}

export interface Finding extends Violation {
	key: string;
}

// Keys are salted with the rule module, this file and the TS version; allow-lists apply after the cache.
export function cachedFindings(
	files: Files,
	ruleFile: string,
	paths: readonly string[],
	check: (program: ts.Program, sf: ts.SourceFile, path: string) => Finding[]
): Finding[] {
	const file = join(
		files.root,
		'node_modules/.cache/template-invariants',
		`${basename(ruleFile, '.ts')}.json`
	);
	let cache: Record<string, { hash: string; findings: Finding[] }> = {};
	try {
		cache = JSON.parse(readFileSync(file, 'utf8')) as typeof cache;
	} catch {
		cache = {};
	}
	const salt = createHash('sha1')
		.update(ts.version)
		.update(readFileSync(ruleFile))
		.update(readFileSync(import.meta.filename))
		.digest('hex');
	const hashOf = closureHashes(files);
	const hashes = new Map(paths.map((path) => [path, `${salt}:${hashOf(path)}`]));
	const stale = paths.filter((path) => cache[path]?.hash !== hashes.get(path));
	const next: typeof cache = {};
	if (stale.length > 0) {
		const program = buildProgram(files, stale);
		for (const path of stale) {
			const sf = program.getSourceFile(join(files.root, path));
			next[path] = {
				hash: hashes.get(path) ?? '',
				findings: sf === undefined ? [] : check(program, sf, path)
			};
		}
	}
	for (const path of paths) next[path] ??= cache[path] ?? { hash: '', findings: [] };
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, JSON.stringify(next));
	return paths.flatMap((path) => next[path]?.findings ?? []);
}
