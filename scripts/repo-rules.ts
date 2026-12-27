import type { Ctx } from './lib/context';
import type { Files } from './lib/files';
import type { Violation } from './lib/report';

const whole = (file: string, msg: string): Violation => ({ file, line: 0, msg });

function linesOf(
	files: Files,
	path: string,
	flag: (line: string, at: number) => string | undefined
): Violation[] {
	return files
		.read(path)
		.split('\n')
		.flatMap((line, i) => {
			const msg = flag(line, i);
			return msg === undefined ? [] : [{ file: path, line: i + 1, msg }];
		});
}

export function lockfileRule({ files }: Ctx): Violation[] {
	return files.has('bun.lock') && !/^\s*"lockfileVersion": 1,/m.test(files.read('bun.lock'))
		? [whole('bun.lock', 'lockfileVersion must stay 1: Dependabot cannot read 2 yet')]
		: [];
}

export function barrelRule({ files }: Ctx): Violation[] {
	return files.list
		.filter((p) => /^(?:apps|packages)\/[^/]+\/src\/(?:.+\/)?index\.[jt]s$/.test(p))
		.map((p) => whole(p, 'barrel file: import the concrete module instead'));
}

export function selfFetchRule({ files }: Ctx): Violation[] {
	return files.list
		.filter((p) =>
			/^apps\/[^/]+\/src\/routes\/(?:.+\/)?\+(?:page|layout)(?:\.server)?\.ts$/.test(p)
		)
		.filter((p) => /fetch\(\s*[`'"]\//.test(files.read(p)))
		.map((p) => whole(p, 'a load fetches its own endpoint: call the use case instead'));
}

const PROSE = /\.(?:ts|js|svelte|css|html|md|jsonc?|ya?ml|toml|sh)$/;
const DASH = new RegExp('[\\u2013\\u2014]');

export function dashRule({ files }: Ctx): Violation[] {
	return files.list
		.filter((p) => PROSE.test(p))
		.flatMap((p) =>
			linesOf(files, p, (line) =>
				DASH.test(line) ? 'em or en dash: use a plain ASCII hyphen "-"' : undefined
			)
		);
}

const HASH_CONFIG =
	/\.(?:ya?ml|toml|sh)$|(?:^|[/.])Dockerfile$|(?:^|\/)(?:\.\w+ignore|CODEOWNERS)$/;
const SLASH_CONFIG = /\.jsonc$|(?:^|\/)tsconfig[\w.]*\.json$/;

export function configCommentsRule({ files }: Ctx): Violation[] {
	return files.list
		.filter((p) => !p.startsWith('.agents/'))
		.flatMap((p) => {
			const comment = HASH_CONFIG.test(p)
				? /^\s*#|\s#(?!\{)/
				: SLASH_CONFIG.test(p)
					? /\/\/|\/\*/
					: undefined;
			if (comment === undefined) return [];
			return linesOf(files, p, (line, i) =>
				!(i === 0 && line.startsWith('#!')) &&
				comment.test(line.replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, ''))
					? 'comment in config: delete it, and put any reason in the commit message or the docs'
					: undefined
			);
		});
}

const DIGEST = /@sha256:[0-9a-f]{64}\b/;
const UNPINNED = 'not pinned: pin images by @sha256 digest and actions by full commit sha';
const USES = /^\s*(?:-\s+)?uses:\s*['"]?([^\s'"]+)/;
const IMAGE = /^\s*(?:-\s+)?image:\s*['"]?([^\s'"[]+)/;
const TOOL_IMAGE = /uses:\s*(docker\/setup-(?:qemu|buildx)-action)@/;

function unpinned(
	files: Files,
	path: string,
	ref: RegExp,
	pinned: (ref: string) => boolean
): Violation[] {
	return linesOf(files, path, (line) => {
		const found = ref.exec(line)?.[1];
		return found === undefined || pinned(found) ? undefined : `${found} is ${UNPINNED}`;
	});
}

function unpinnedTools(files: Files, path: string): Violation[] {
	const lines = files.read(path).split('\n');
	return linesOf(files, path, (line, i) => {
		const action = TOOL_IMAGE.exec(line)?.[1];
		if (action === undefined) return undefined;
		const next = lines.findIndex((other, at) => at > i && /^\s*- /.test(other));
		return DIGEST.test(lines.slice(i, next === -1 ? undefined : next).join('\n'))
			? undefined
			: `the image ${action} runs is ${UNPINNED}`;
	});
}

export function pinsRule({ files }: Ctx): Violation[] {
	return files.list
		.filter((p) => !p.startsWith('.agents/'))
		.flatMap((p) => {
			if (/(?:^|[/.])Dockerfile$/.test(p)) {
				const stages = new Set(['scratch']);
				return unpinned(files, p, /^FROM\s+(?:--\S+\s+)*(\S+.*)$/i, (from) => {
					const [image = '', , stage] = from.split(/\s+/);
					if (stage) stages.add(stage);
					return DIGEST.test(image) || image.includes('${') || stages.has(image);
				});
			}
			if (!/\.ya?ml$/.test(p)) return [];
			return [
				...unpinnedTools(files, p),
				...unpinned(
					files,
					p,
					USES,
					(uses) => uses.startsWith('./') || /@[0-9a-f]{40}$/.test(uses) || DIGEST.test(uses)
				),
				...unpinned(files, p, IMAGE, (image) => DIGEST.test(image) || image.includes('${'))
			];
		});
}

const JS_CONFIG =
	/(?:^|\/)(?:[\w.-]+\.config|\.dependency-cruiser)\.[cm]?js$|^(?:(?:apps|packages)\/[^/]+\/)?(?:scripts\/.+|[^/]+)\.[cm]?js$/;

export function configsTsRule({ files }: Ctx): Violation[] {
	return files.list
		.filter((p) => JS_CONFIG.test(p))
		.map((p) => whole(p, 'JavaScript config or script: write it in TypeScript'));
}

const HANDLE_ERROR =
	/export\s+(?:const|(?:async\s+)?function)\s+handleError\b|export\s*\{[^}]*\bhandleError\b/;

export function handleErrorRule({ files }: Ctx): Violation[] {
	return files.list
		.filter((p) => /^apps\/[^/]+\/src\/hooks\.server\.ts$/.test(p))
		.filter((p) => !HANDLE_ERROR.test(files.read(p)))
		.map((p) => whole(p, 'exports no handleError: unknown errors would leak internals'));
}
