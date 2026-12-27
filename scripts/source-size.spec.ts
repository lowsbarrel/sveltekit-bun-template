import { describe, expect, it } from 'vitest';
import { tempRepo } from './lib/temp-repo';
import { sourceSizeRule, sourceViolations } from './source-size';

const msgs = (file: string, code: string) =>
	sourceViolations(file, code).map((v) => `${v.line} ${v.msg}`);

const MANY = (n: number) => `0 ${n} comments (limit 2): keep only the non-obvious constraints`;

describe('source size and comments', () => {
	it('passes short code with at most two one-line comments and directives', () => {
		const code = `// why one\nconst a = 'http://x';\n// oxlint-disable-next-line x -- the reason it is safe\n// why two\nexport { a };\n`;
		expect(msgs('a.ts', code)).toEqual([]);
	});

	it('flags a suppression without a reason of ten characters', () => {
		const code =
			'<script lang="ts">\n// oxlint-disable-next-line x\nconst a = 1;\n/* oxlint-disable y -- short */\n</script>\n<!-- check-svelte-ignore z -->\n<!-- check-svelte-ignore z -- the escaping happens upstream -->\n';
		const msg = 'suppression without a reason: end it with " -- <why>" (10+ characters)';
		expect(msgs('a.svelte', code)).toEqual([`2 ${msg}`, `4 ${msg}`, `6 ${msg}`]);
	});

	it('flags a doc comment, a multi-line comment and a third comment', () => {
		expect(msgs('a.ts', '/** doc */\nexport const a = 1;\n')).toEqual([
			'1 doc comment: delete it; names and types document the code'
		]);
		expect(msgs('a.ts', '// one\n// two\nexport const a = 1;\n')).toEqual([
			'2 multi-line comment: cut it to one line or delete it'
		]);
		expect(
			msgs('a.ts', '// a\nconst a = 1;\n// b\nconst b = 2;\n// c\nexport { a, b };\n')
		).toEqual([MANY(3)]);
	});

	it('counts svelte markup and css comments', () => {
		const code =
			'<script lang="ts">\n// a\n</script>\n<!-- b -->\n\n<p>{x /* c */}</p>\n<style>\n/* d */\n</style>\n';
		expect(msgs('a.svelte', code)).toEqual([MANY(4)]);
	});

	it('flags more than 400 lines of code but not blank or comment lines', () => {
		const lines = (n: number) =>
			Array.from({ length: n }, (_, i) => `const a${i} = ${i};`).join('\n');
		expect(msgs('a.ts', `${lines(400)}\n\n\n// x\n`)).toEqual([]);
		expect(msgs('a.ts', lines(401))).toEqual([
			'0 401 lines of code: split it by responsibility (limit 400)'
		]);
	});

	it('checks every source file but skills and semgrep fixtures', () => {
		const doc = '/** doc */\n';
		const ctx = tempRepo({
			'apps/web/vite.config.ts': doc,
			'packages/ui/src/app.css': doc,
			'.semgrep/tests/bun.ts': doc,
			'.agents/skills/a/sample.ts': doc,
			'docs/a.md': doc
		});
		expect(
			sourceSizeRule(ctx)
				.map((v) => v.file)
				.toSorted()
		).toEqual(['apps/web/vite.config.ts', 'packages/ui/src/app.css']);
	});
});
