import type { Ctx } from './lib/context';
import { allowList, type AllowList, type Violation } from './lib/report';

const HEXAGON =
	/^packages\/core\/src\/[^/]+\/(?:.+\/)?(?:(?:domain|ports|validation|service|(?:[\w-]+-)?testing)|[\w.-]+\.spec)\.ts$/;

const ALLOWED = allowList('scripts/feature-files.ts', 'feature-files', {});

// Layer rules key on the file name, so a module with any other name escapes them.
export function featureFilesRule({ files }: Ctx, allowed: AllowList = ALLOWED): Violation[] {
	return files
		.under('packages/core/src')
		.filter((path) => !HEXAGON.test(path) && !allowed.has(path))
		.map((file) => ({
			file,
			line: 0,
			msg: 'core holds <feature>/{domain,ports,validation,service,testing}.ts and specs only: move this code into one of them so the layer rules see it'
		}));
}
