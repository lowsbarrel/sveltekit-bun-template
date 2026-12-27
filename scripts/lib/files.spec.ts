import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { index } from './files';
import { tempRepo } from './temp-repo';

it('reads the staged content, not the working tree, when staged', () => {
	const { root } = tempRepo({ 'a.ts': 'staged\n', 'b.ts': 'same\n' });
	Bun.spawnSync(['git', 'init', '-q'], { cwd: root });
	Bun.spawnSync(['git', 'add', 'a.ts', 'b.ts'], { cwd: root });
	writeFileSync(join(root, 'a.ts'), 'unstaged edit\n');
	writeFileSync(join(root, 'c.ts'), 'untracked\n');
	const staged = index(root, true);
	expect([staged.read('a.ts'), staged.read('b.ts'), staged.has('c.ts')]).toEqual([
		'staged\n',
		'same\n',
		false
	]);
	expect(index(root).read('a.ts')).toBe('unstaged edit\n');
});
