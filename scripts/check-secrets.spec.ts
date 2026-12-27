import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { secrets } from './check-secrets';
import { index } from './lib/files';
import type { Violation } from './lib/report';
import { tempRepo } from './lib/temp-repo';

const KEY = `const id = 'AKIA${'Q'.repeat(16)}';\n`;

const report = (found: readonly Violation[]) =>
	found.map((v) => `${v.file}:${v.line} ${v.msg}`).toSorted();

it.each([
	['private key', `-----BEGIN PRIVATE KEY-----\n${'a'.repeat(20)}`],
	['age secret key', `AGE-SECRET-KEY-1${'Q'.repeat(58)}`],
	['AWS access key id', `AKIA${'Q'.repeat(16)}`],
	['secret API key', `sk_live_${'a'.repeat(16)}`],
	['Slack token', `xoxb-${'a'.repeat(10)}`],
	['GitHub token', `ghp_${'a'.repeat(30)}`],
	['GitHub token', `github_pat_${'a'.repeat(30)}`],
	['credential in a URL', 'postgres://app:hunter2\x4010.0.0.5/app'],
	['private JWK', `{ "d": "${'a'.repeat(20)}" }`]
])('flags a %s with its line', (label, secret) => {
	const ctx = tempRepo({ 'src/a.ts': `const a = 1;\n${secret}\n` });
	expect(report(secrets(ctx.files))).toEqual([`src/a.ts:2 looks like a secret: ${label}`]);
});

it('passes local, single-label and example hosts, lockfiles and binaries', () => {
	const ctx = tempRepo({
		'src/a.ts': `const url = 'postgresql://postgres:postgres@localhost:5432/app';\nconst api = 'https://svc:hunter2@api.example.com postgres://app:pw@db:5432/app';\n`,
		'bun.lock': KEY,
		'logo.png': `\0${KEY}`,
		'.env.example': 'OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318\n'
	});
	expect(secrets(ctx.files)).toEqual([]);
});

it('refuses a tracked environment file but scans the example', () => {
	const ctx = tempRepo({ '.env': 'A=1\n', 'apps/web/.env.test': 'A=1\n', '.env.example': KEY });
	expect(report(secrets(ctx.files))).toEqual([
		'.env.example:1 looks like a secret: AWS access key id',
		'.env:0 an environment file is tracked: only .env.example may be',
		'apps/web/.env.test:0 an environment file is tracked: only .env.example may be'
	]);
});

it('reads the staged content of the given paths, not the working tree', () => {
	const { root } = tempRepo({ 'a.ts': KEY, 'b.ts': KEY });
	Bun.spawnSync(['git', 'init', '-q'], { cwd: root });
	Bun.spawnSync(['git', 'add', 'a.ts', 'b.ts'], { cwd: root });
	writeFileSync(join(root, 'a.ts'), 'cleaned but not staged\n');
	expect(report(secrets(index(root, true), ['a.ts', 'deleted.ts']))).toEqual([
		'a.ts:1 looks like a secret: AWS access key id'
	]);
});
