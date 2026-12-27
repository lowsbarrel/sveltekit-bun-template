import { expect, it } from 'vitest';
import { featureFilesRule } from './feature-files';
import { AllowList } from './lib/report';
import { tempRepo } from './lib/temp-repo';

const KEPT = {
	'packages/core/package.json': '{}',
	'packages/core/src/notes/domain.ts': '',
	'packages/core/src/notes/ports.ts': '',
	'packages/core/src/notes/validation.ts': '',
	'packages/core/src/notes/service.ts': '',
	'packages/core/src/notes/sharing/service.ts': '',
	'packages/core/src/notes/testing.ts': '',
	'packages/core/src/notes/memory-testing.ts': '',
	'packages/core/src/notes/sharing.spec.ts': '',
	'packages/adapters/src/mail/mailer.ts': ''
};
const HELPER = { 'packages/core/src/notes/helpers.ts': '' };

const check = (extra: Record<string, string>, allowed = new AllowList('x', 'x', {})) =>
	featureFilesRule(tempRepo({ ...KEPT, ...extra }), allowed)
		.map((v) => v.file)
		.toSorted();

it('passes the hexagon names, specs and testing helpers', () => {
	expect(check({})).toEqual([]);
});

it('flags a module with any other name, and one outside a feature', () => {
	expect(check({ ...HELPER, 'packages/core/src/service.ts': '' })).toEqual([
		'packages/core/src/notes/helpers.ts',
		'packages/core/src/service.ts'
	]);
});

it('honours an allow-list entry and reports it once it suppresses nothing', () => {
	const allowed = new AllowList('x', 'x', { 'packages/core/src/notes/helpers.ts': 'reason' });
	expect(check({}, allowed)).toEqual([]);
	expect(allowed.unused()).toHaveLength(1);
	expect(check(HELPER, allowed)).toEqual([]);
	expect(allowed.unused()).toEqual([]);
});
