import { context } from './lib/context';
import { ROOT } from './lib/files';
import { allowLists, print } from './lib/report';
import { RULES } from './rules';

const args = process.argv.slice(2);
const staged = args.includes('--staged');
const asked = args.filter((arg) => !/[./]/.test(arg) && arg !== '--staged');
const files = args.filter((arg) => /[./]/.test(arg));
const unknown = asked.filter((name) => RULES[name] === undefined);
if (unknown.length > 0) {
	console.error(
		`check:invariants - unknown rule ${unknown.join(', ')}; known: ${Object.keys(RULES).join(', ')}`
	);
	process.exit(2);
}
const ctx = context(ROOT, staged);
const ran = asked.length > 0 ? asked : Object.keys(RULES);
const violations = ran
	.flatMap((name) => (RULES[name]?.(ctx) ?? []).map((v) => ({ ...v, msg: `[${name}] ${v.msg}` })))
	.filter((v) => files.length === 0 || files.includes(v.file));
if (files.length === 0)
	violations.push(
		...allowLists.filter((list) => ran.includes(list.rule)).flatMap((list) => list.unused())
	);
print('check:invariants', violations, `no violations (${ran.length} rules)`);
