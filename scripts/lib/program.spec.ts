import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { tempRepo } from './temp-repo';

it('reuses cached findings until the rule source changes', () => {
	const ctx = tempRepo({ 'a.ts': 'export const a = 1;\n', 'rule.ts': 'v1\n' });
	const ruleFile = join(ctx.root, 'rule.ts');
	const run = (msg: string) =>
		ctx
			.typed(ruleFile, ['a.ts'], () => [{ file: 'a.ts', line: 1, key: 'a', msg }])
			.map((f) => f.msg);
	expect(run('first')).toEqual(['first']);
	expect(run('second')).toEqual(['first']);
	writeFileSync(ruleFile, 'v2\n');
	expect(run('second')).toEqual(['second']);
});
