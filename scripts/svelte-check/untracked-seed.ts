import { type Node, kid, kids, programs, str, walk } from './ast';
import type { Context } from './scope';

const RULE = 'no-untracked-prop-seed';
const MESSAGE =
	'Seed editable drafts with a writable $derived(prop) so they follow the server after refreshAll(); keep a one-shot seed with check-svelte-ignore and a reason.';

const calls = (n: Node | undefined, name: string) =>
	n?.type === 'CallExpression' && str(kid(n, 'callee') ?? n, 'name') === name;

function insideState(c: Context, n: Node) {
	for (let p = c.parent.get(n); p; p = c.parent.get(p)) if (calls(p, '$state')) return true;
	return false;
}

function references(c: Context, name: string, declared: Node) {
	const refs: Node[] = [];
	walk(c.root, (n) => {
		if (n === declared || n.type !== 'Identifier' || str(n, 'name') !== name) return;
		const p = c.parent.get(n);
		if (p?.type === 'MemberExpression' && kid(p, 'property') === n && !p['computed']) return;
		if (p?.type === 'Property' && kid(p, 'key') === n && !p['shorthand']) return;
		refs.push(n);
	});
	return refs;
}

export function untrackedSeeds(c: Context) {
	for (const program of programs(c.root)) {
		for (const m of c.source
			.slice(program.start, program.end)
			.matchAll(/svelte-ignore\s+state_referenced_locally/g)) {
			const at = program.start + m.index;
			const statement = kids(program, 'body').find((s) => s.start > at);
			c.report(RULE, statement ?? { start: at, end: at + m[0].length }, MESSAGE);
		}
		walk(program, (n) => {
			if (calls(n, 'untrack') && insideState(c, n)) c.report(RULE, n, MESSAGE);
		});
		for (const statement of kids(program, 'body'))
			for (const d of statement.type === 'VariableDeclaration'
				? kids(statement, 'declarations')
				: []) {
				const id = kid(d, 'id');
				const name = id?.type === 'Identifier' ? str(id, 'name') : undefined;
				if (!id || !name || !calls(kid(d, 'init'), 'untrack')) continue;
				const refs = references(c, name, id);
				if (refs.length > 0 && refs.every((r) => insideState(c, r))) c.report(RULE, d, MESSAGE);
			}
	}
}
