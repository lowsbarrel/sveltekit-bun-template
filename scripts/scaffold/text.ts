import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const KEBAB = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

interface Names {
	kebab: string;
	camel: string;
	pascal: string;
	upper: string;
	words: string;
}

export interface Feature {
	dir: string;
	entity: Names;
	plural: Names;
}

export interface Plan {
	files: Record<string, string>;
	edits: Record<string, string>;
	next: string[];
}

export function names(kebab: string): Names {
	if (!KEBAB.test(kebab)) throw new Error(`"${kebab}" is not lowercase kebab-case`);
	const parts = kebab.split('-');
	const pascal = parts.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('');
	return {
		kebab,
		camel: pascal.charAt(0).toLowerCase() + pascal.slice(1),
		pascal,
		upper: parts.join('_').toUpperCase(),
		words: parts.join(' ')
	};
}

// A mass noun (billing, health) has no plural ending and stays as it is.
function singular(kebab: string): string {
	if (kebab.endsWith('ies')) return `${kebab.slice(0, -3)}y`;
	if (/(?:ss|us|x|ch|sh)es$/.test(kebab)) return kebab.slice(0, -2);
	return /[^siu]s$/.test(kebab) ? kebab.slice(0, -1) : kebab;
}

export function feature(name: string): Feature {
	const plural = names(name);
	return { dir: `packages/core/src/${name}`, entity: names(singular(name)), plural };
}

export function read(root: string, path: string): string {
	const file = join(root, path);
	if (!existsSync(file)) throw new Error(`${path} does not exist`);
	return readFileSync(file, 'utf8');
}

export function apply(root: string, { files, edits }: Plan): string[] {
	const taken = Object.keys(files).filter((path) => existsSync(join(root, path)));
	if (taken.length > 0) throw new Error(`refusing to overwrite: ${taken.join(', ')} exists`);
	const touched = [...Object.entries(files), ...Object.entries(edits)];
	for (const [path, code] of touched) {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), code);
	}
	return touched.map(([path]) => path);
}

const bare = (item: string) => item.replace(/^type /, '');

function importLine(from: string, specifiers: readonly string[]): string {
	const types = specifiers.every((item) => item.startsWith('type '));
	const list = (types ? specifiers.map(bare) : specifiers).join(', ');
	return `import ${types ? 'type ' : ''}{ ${list} } from '${from}';`;
}

// `type X` in specifiers marks a type-only name; an existing import of the module is merged, never repeated.
export function ensureImport(code: string, from: string, specifiers: readonly string[]): string {
	const imports = [...code.matchAll(/^import (type )?\{([^}]*)\} from '([^']+)';$/gm)];
	const existing = imports.find(([, , , module]) => module === from);
	if (existing === undefined) {
		const line = importLine(from, specifiers);
		const last = imports.at(-1);
		if (last === undefined) return `${line}\n${code === '' ? '' : `\n${code}`}`;
		const end = last.index + last[0].length;
		return `${code.slice(0, end)}\n${line}${code.slice(end)}`;
	}
	const [whole, typeOnly, list = ''] = existing;
	const listed = list
		.split(',')
		.map((item) => item.trim())
		.filter((item) => item !== '')
		.map((item) => (typeOnly === undefined ? item : `type ${item}`));
	const have = new Set(listed.map(bare));
	const added = specifiers.filter((item) => !have.has(bare(item)));
	if (added.length === 0) return code;
	const line = importLine(from, [...listed, ...added]);
	return code.slice(0, existing.index) + line + code.slice(existing.index + whole.length);
}

interface Manifest {
	dependencies?: Record<string, string>;
}

export function zodEdit(root: string, workspace: string): Record<string, string> {
	const path = `packages/${workspace}/package.json`;
	const current = JSON.parse(read(root, path)) as Manifest;
	if (current.dependencies?.['zod'] !== undefined) return {};
	const errors = JSON.parse(read(root, 'packages/errors/package.json')) as Manifest;
	const zod = errors.dependencies?.['zod'];
	if (zod === undefined) throw new Error('packages/errors/package.json does not depend on zod');
	const dependencies = Object.fromEntries(
		Object.entries({ ...current.dependencies, zod }).sort(([a], [b]) => a.localeCompare(b))
	);
	return { [path]: `${JSON.stringify({ ...current, dependencies }, null, '\t')}\n` };
}
