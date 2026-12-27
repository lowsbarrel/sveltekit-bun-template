import { expect, it } from 'vitest';
import { tempRepo } from '../lib/temp-repo';
import { specIndex } from './specs';

it('judges a file by the specs that import it, else by those one import further, never by an app', () => {
	const { files } = tempRepo({
		'packages/core/src/a/domain.ts': '',
		'packages/core/src/a/service.ts': "import { limit } from './domain';",
		'packages/core/src/a/service.spec.ts': "import { run } from './service';",
		'packages/core/src/b/service.spec.ts': "import { run } from '@template/core/a/service';",
		'packages/core/src/lonely.ts': '',
		'apps/web/src/a.spec.ts': "import { limit } from '@template/core/a/domain';"
	});
	const specsOf = specIndex(files);
	const both = ['packages/core/src/a/service.spec.ts', 'packages/core/src/b/service.spec.ts'];
	expect(specsOf('packages/core/src/a/service.ts')).toEqual(both);
	expect(specsOf('packages/core/src/a/domain.ts')).toEqual(both);
	expect(specsOf('packages/core/src/lonely.ts')).toEqual([]);
});
