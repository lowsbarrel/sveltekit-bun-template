import { index, ROOT, type Files } from './lib/files';
import { print, type Violation } from './lib/report';

const PATTERNS: [RegExp, string][] = [
	[
		/-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----(?:\r?\n|\\n)[A-Za-z0-9+/=]{20}/g,
		'private key'
	],
	[/AGE-SECRET-KEY-(?:PQ-)?1[0-9A-Z]{58}/g, 'age secret key'],
	[/AKIA[0-9A-Z]{16}/g, 'AWS access key id'],
	[/sk_(?:live|test)_[A-Za-z0-9]{16,}/g, 'secret API key'],
	[/xox[baprs]-[A-Za-z0-9-]{10,}/g, 'Slack token'],
	[/(?:gh[pousr]|github_pat)_[A-Za-z0-9_]{30,}/g, 'GitHub token'],
	[
		/[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:[^\s@/]+@(?!127\.|(?:[\w-]+\.)*example\b)[\w-]+\.[\w.-]+/g,
		'credential in a URL'
	],
	[/"d"\s*:\s*"[A-Za-z0-9_-]{20,}"/g, 'private JWK']
];

export function secrets(files: Files, only: readonly string[] = files.list): Violation[] {
	return only
		.filter((file) => files.has(file))
		.flatMap((file) => {
			if (/(?:^|\/)\.env[^/]*$/.test(file) && !file.endsWith('.env.example'))
				return [{ file, line: 0, msg: 'an environment file is tracked: only .env.example may be' }];
			const content = files.read(file);
			if (file.endsWith('.lock') || content.includes('\0')) return [];
			return PATTERNS.flatMap(([re, label]) =>
				[...content.matchAll(re)].map((m) => ({
					file,
					line: content.slice(0, m.index).split('\n').length,
					msg: `looks like a secret: ${label}`
				}))
			);
		});
}

// Given paths (the pre-commit staged files), scans their staged content only.
if (import.meta.main) {
	const staged = process.argv.slice(2);
	const found = staged.length > 0 ? secrets(index(ROOT, true), staged) : secrets(index());
	if (found.length > 0)
		console.error(
			'Rotate the credential immediately if real. If it is a false positive, refine scripts/check-secrets.ts.\n'
		);
	print('check:secrets', found, 'no tracked secrets');
}
