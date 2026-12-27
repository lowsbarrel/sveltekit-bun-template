import { catalogRule } from './catalog';
import { featureFilesRule } from './feature-files';
import { fieldCodesRule } from './field-codes';
import type { Rule } from './lib/context';
import { outboundBoundsRule } from './outbound-bounds';
import {
	barrelRule,
	configCommentsRule,
	configsTsRule,
	dashRule,
	handleErrorRule,
	lockfileRule,
	pinsRule,
	selfFetchRule
} from './repo-rules';
import { routeLogicRule } from './route-logic';
import { silentCatchRule } from './silent-catch';
import { sourceSizeRule } from './source-size';
import { specMocksRule } from './test-doubles';
import { unknownParsedRule } from './unknown-parsed';
import { workflowTrustRule } from './workflow-trust';

export const RULES: Record<string, Rule> = {
	lockfile: lockfileRule,
	barrels: barrelRule,
	'self-fetch': selfFetchRule,
	dashes: dashRule,
	'source-size': sourceSizeRule,
	'config-comments': configCommentsRule,
	pins: pinsRule,
	'configs-ts': configsTsRule,
	'handle-error': handleErrorRule,
	catalog: catalogRule,
	'feature-files': featureFilesRule,
	'outbound-bounds': outboundBoundsRule,
	'silent-catch': silentCatchRule,
	'unknown-parsed': unknownParsedRule,
	'route-logic': routeLogicRule,
	'field-codes': fieldCodesRule,
	'spec-mocks': specMocksRule,
	'workflow-trust': workflowTrustRule
};
