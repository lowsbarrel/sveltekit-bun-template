import { expect, it } from 'vitest';
import { tempRepo } from './lib/temp-repo';
import { specMocksRule } from './test-doubles';

const FILE = 'packages/core/src/orders/service.spec.ts';
const lines = (files: Record<string, string>) =>
	specMocksRule(tempRepo(files)).map(({ file, line }) => `${file}:${line}`);

it('flags a spec that replaces our own module, by any path to it', () => {
	const spec = `vi.mock('./domain', () => ({}));
vi.doMock('@template/core/orders/service', () => ({}));
vi.mock('#lib/server/endpoint');
vi.mock(import('../notes/service'), () => ({}));`;
	expect(lines({ [FILE]: spec })).toEqual([1, 2, 3, 4].map((line) => `${FILE}:${line}`));
});

it('passes a third-party module, the framework, the container and code that is no spec', () => {
	const spec = `vi.mock('$app/navigation', () => ({}));
vi.mock('nodemailer');
vi.mock('#lib/server/container', () => ({ container }));
const text = "vi.mock('./domain')";`;
	expect(
		lines({ [FILE]: spec, 'packages/core/src/orders/testing.ts': "vi.mock('./domain');" })
	).toEqual([]);
});
