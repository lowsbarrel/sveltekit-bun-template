import { type Node, attrValues, kid, kids, staticValue, str, walk } from './ast';
import { Origins } from './origins';
import type { Context } from './scope';

// Keys that pick the row or the next page, never an editable field.
const IDENTITY = /^(id|[a-z]\w*Id|slug|token|next)$/;
const PRECONDITION = /^(updatedAt|version|expectedVersion|expectedUpdatedAt)$/;
const NOT_UPDATE = /\?\/(delete|remove|revoke|create|add|test|reject|approve)(?![a-z])/;

const attr = (el: Node, name: string) =>
	kids(el, 'attributes').find((a) => a.type === 'Attribute' && str(a, 'name') === name);

const fixed = (el: Node, name: string) => {
	const a = attr(el, name);
	return a ? staticValue(a) : undefined;
};

function repostedFields(form: Node, origins: Origins): string[] {
	const loaded = new Set<string>();
	const found = { edits: false, guarded: false, spread: false };
	walk(form, (el) => {
		if (el.type !== 'RegularElement' && el.type !== 'Component') return;
		const name = fixed(el, 'name');
		if (name === undefined || IDENTITY.test(name ?? '')) return;
		found.guarded ||= PRECONDITION.test(name ?? '');
		const type = str(el, 'name') === 'button' ? 'submit' : fixed(el, 'type');
		const hidden = type === 'hidden';
		found.edits ||= !hidden && type !== 'submit' && type !== 'button';
		const value = hidden ? attr(el, 'value') : undefined;
		const loadedValue =
			value && attrValues(value).some((v) => origins.of(kid(v, 'expression')) === 'loaded');
		if (!loadedValue) return;
		loaded.add(name ?? 'every key of a record');
		found.spread ||= name === null;
	});
	const reverts = found.edits || found.spread || loaded.size > 1;
	return reverts && !found.guarded ? [...loaded] : [];
}

export function staleReposts(c: Context) {
	const forms: Node[] = [];
	walk(c.root, (n) => {
		const post = n.type === 'RegularElement' && fixed(n, 'method')?.toLowerCase() === 'post';
		if (post && str(n, 'name') === 'form' && !NOT_UPDATE.test(fixed(n, 'action') ?? ''))
			forms.push(n);
	});
	if (forms.length === 0) return;
	const origins = new Origins(c);
	for (const form of forms) {
		const fields = repostedFields(form, origins);
		if (fields.length > 0)
			c.report(
				'no-stale-repost',
				form,
				`This form posts loaded ${fields.join(', ')} back as hidden inputs: a stale tab silently reverts what another tab saved. Post only the fields this form edits and update partially, or post an updatedAt precondition.`
			);
	}
}
