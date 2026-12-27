import {
	type Node,
	ELEMENTS,
	attrValues,
	findAttr,
	hasShorthand,
	isShorthand,
	kid,
	kids,
	sameTokens,
	staticValue,
	str,
	stringConstant,
	walk
} from './ast';
import { appImports, appRules } from './apps';
import { attribute, dupeDirectives } from './attributes';
import { formReset } from './forms';
import type { Context } from './scope';
import { styleRules } from './style';

const SPECIAL = new Set(['head', 'body', 'window', 'document', 'element', 'options']);
const BUTTON_TYPES = new Set(['button', 'submit', 'reset']);
const TEXT_PHRASE: Record<string, string> = {
	ObjectExpression: 'object',
	ArrayExpression: 'array',
	ArrowFunctionExpression: 'function',
	FunctionExpression: 'function',
	ClassExpression: 'class'
};
const VALIDITY_GATE = new RegExp(
	[
		/!\s*(?:[\w$]+\??\.)*(?:\w*(?:Valid|Ready|Complete|Filled)|valid|ready|complete|filled|can[A-Z]\w*)\b/,
		/\w*(?:[Ii]nvalid|[Ii]ncomplete|[Ee]mpty)/,
		/\.trim\(\)/,
		/(?<![!=])={2,3}\s*(?:''|"")|(?:''|"")\s*={2,3}/,
		/\.length\s*(?:={2,3}\s*0|<\s*1)\b|!\s*[\w$.]+\.length\b/
	]
		.map((r) => r.source)
		.join('|')
);

const splitBy = (op: string, n: Node): Node[] =>
	n.type === 'LogicalExpression' && n['operator'] === op
		? [...splitBy(op, kid(n, 'left') ?? n), ...splitBy(op, kid(n, 'right') ?? n)]
		: [n];

function dupeElseIf(c: Context, node: Node) {
	const equal = (a: Node, b: Node): boolean => {
		if (a.type !== b.type) return false;
		const [al, ar, bl, br] = [kid(a, 'left'), kid(a, 'right'), kid(b, 'left'), kid(b, 'right')];
		const op = a['operator'];
		const logical = a.type === 'LogicalExpression' && (op === '||' || op === '&&');
		if (logical && op === b['operator'] && al && ar && bl && br)
			return (equal(al, bl) && equal(ar, br)) || (equal(al, br) && equal(ar, bl));
		return sameTokens(c.source, a, b);
	};
	const orOperands = (n: Node) => splitBy('||', n).map((o) => splitBy('&&', o));
	const test = kid(node, 'test');
	if (!test) return;
	const isAnd = test.type === 'LogicalExpression' && test['operator'] === '&&';
	const list = (isAnd ? [...splitBy('&&', test), test] : [test]).map((n) => ({
		node: n,
		operands: orOperands(n)
	}));
	for (let target = node; ;) {
		const fragment = c.parent.get(target);
		const owner = fragment && c.parent.get(fragment);
		if (owner?.type !== 'IfBlock' || kid(owner, 'alternate') !== fragment) return;
		target = owner;
		const current = orOperands(kid(owner, 'test') ?? owner);
		for (const cond of list) {
			cond.operands = cond.operands.filter(
				(or) => !current.some((cur) => cur.every((a) => or.some((b) => equal(a, b))))
			);
			if (cond.operands.length > 0) continue;
			c.report(
				'no-dupe-else-if-blocks',
				cond.node,
				'This branch can never execute. Its condition is a duplicate or covered by previous conditions in the `{#if}` / `{:else if}` chain. Delete it or fix the condition.'
			);
			return;
		}
	}
}

function buttonType(c: Context, el: Node) {
	const { source, report } = c;
	const type = findAttr(el, 'type', source);
	const value = type && staticValue(type);
	const attrs = kids(el, 'attributes');
	if (type && attrValues(type).length === 0)
		report(
			'button-has-type',
			type,
			'A value must be set for button type attribute. Use "button", "submit" or "reset".'
		);
	else if (type && typeof value === 'string' && !BUTTON_TYPES.has(value))
		report(
			'button-has-type',
			type,
			`${value} is an invalid value for button type attribute. Use "button", "submit" or "reset".`
		);
	else if (
		!type &&
		!attrs.some((a) => a.type === 'BindDirective' && str(a, 'name') === 'type') &&
		!hasShorthand(el, 'type', source) &&
		!attrs.some((a) => a.type === 'SpreadAttribute')
	)
		report(
			'button-has-type',
			el,
			'Missing an explicit type attribute for button. Add type="button" or type="submit".'
		);
}

function validityDisabledSubmit(c: Context, el: Node) {
	const type = findAttr(el, 'type', c.source);
	const submit = type && staticValue(type) === 'submit';
	const disabled = submit && findAttr(el, 'disabled', c.source);
	if (!disabled || !VALIDITY_GATE.test(c.source.slice(disabled.start, disabled.end))) return;
	c.report(
		'no-validity-disabled-submit',
		disabled,
		'Submit stays enabled and validates on press; disabled only while pending. For a type-to-confirm destructive action add <!-- check-svelte-ignore no-validity-disabled-submit -- <why> -->.'
	);
}

function checkableInput(c: Context, el: Node) {
	const attrs = kids(el, 'attributes');
	const type = attrs.find(
		(a) =>
			a.type === 'Attribute' &&
			!isShorthand(a, c.source) &&
			str(a, 'name')?.toLowerCase() === 'type'
	);
	const visited = new Set<Node>();
	const constInit = (id: Node) => {
		const v = visited.has(id) ? undefined : c.scope.resolved.get(id);
		visited.add(id);
		const first = v?.ids.length === 1 ? v.ids[0] : undefined;
		const decl = first && c.parent.get(first);
		if (!v || decl?.type !== 'VariableDeclarator' || kid(decl, 'id') !== first) return undefined;
		const readOnly = v.refs.every((r) => (r.id === first ? r.write : !r.write));
		return c.parent.get(decl)?.['kind'] === 'const' || readOnly ? kid(decl, 'init') : undefined;
	};
	const [v, extra] = type ? attrValues(type) : [];
	const expr = v && kid(v, 'expression');
	const text = v?.type === 'Text' ? str(v, 'data') : expr && stringConstant(expr, constInit);
	const kind = !v || extra ? undefined : text?.toLowerCase();
	const bind = attrs.find((a) => a.type === 'BindDirective' && str(a, 'name') === 'value');
	const rule = 'no-bind-value-on-checkable-inputs';
	if (bind && kind === 'checkbox')
		c.report(
			rule,
			bind,
			'`bind:value` does not work on checkbox inputs. Did you mean `bind:checked` or `bind:group`?'
		);
	if (bind && kind === 'radio')
		c.report(rule, bind, '`bind:value` does not work on radio inputs. Did you mean `bind:group`?');
}

function element(c: Context, el: Node, app: boolean) {
	const name = str(el, 'name') ?? '';
	const regular = el.type === 'RegularElement';
	if (regular && name === 'button') buttonType(c, el);
	if (regular && name === 'input') checkableInput(c, el);
	if (regular && name === 'form') formReset(c, el);
	validityDisabledSubmit(c, el);
	if (regular && SPECIAL.has(name))
		c.report(
			'no-raw-special-elements',
			el,
			`Special ${name} element is deprecated in v5, use svelte:${name} instead.`
		);
	for (const a of kids(el, 'attributes')) attribute(c, el, a);
	dupeDirectives(c, el, 'OnDirective', 'no-dupe-on-directives', 'on:');
	dupeDirectives(c, el, 'UseDirective', 'no-dupe-use-directives', 'use:');
	styleRules(el, c.source, c.report);
	if (app) appRules(c, el);
}

function mustache(c: Context, tag: Node, owner: Node | undefined) {
	const expr = kid(tag, 'expression');
	if (!expr || (owner?.type === 'Attribute' && isShorthand(owner, c.source))) return;
	const phrase = TEXT_PHRASE[expr.type];
	const single = owner?.type === 'Attribute' && attrValues(owner).length === 1;
	if (phrase && !single)
		c.report(
			'no-object-in-text-mustaches',
			tag,
			`Unexpected ${phrase} in text mustache interpolation. Interpolate a string field of it instead.`
		);
	if (tag.type === 'HtmlTag') return;
	const isString = expr.type === 'Literal' && typeof expr['value'] === 'string';
	const isTemplate = expr.type === 'TemplateLiteral' && kids(expr, 'expressions').length === 0;
	const raw = c.source.slice(expr.start + 1, expr.end - 1);
	if (!isString && !isTemplate) return;
	if ((isTemplate && /[\n\r]/.test(raw)) || raw.includes('{')) return;
	c.report(
		'no-useless-mustaches',
		tag,
		'Unexpected mustache interpolation with a string literal value.'
	);
}

function eachBlock(c: Context, n: Node) {
	const key = kid(n, 'key');
	if (kid(n, 'context') && !key) c.report('require-each-key', n, 'Each block should have a key');
	if (!key) return;
	const own = [...(c.scope.scopeOf.get(n)?.vars.values() ?? [])];
	if (own.some((v) => v.refs.some((r) => key.start <= r.id.start && r.id.end <= key.end))) return;
	c.report(
		'valid-each-key',
		key,
		'Expected key to use the variables which are defined by the `{#each}` block.'
	);
}

export function templateRules(c: Context, app: boolean) {
	walk(kid(c.root, 'fragment') ?? c.root, (n, owner) => {
		if (ELEMENTS[n.type]) element(c, n, app);
		else if (n.type === 'ExpressionTag' || n.type === 'HtmlTag') mustache(c, n, owner);
		if (n.type === 'HtmlTag') c.report('no-at-html-tags', n, '`{@html}` can lead to XSS attack.');
		else if (n.type === 'DebugTag') c.report('no-at-debug-tags', n, 'Unexpected `{@debug}`.');
		else if (n.type === 'IfBlock') dupeElseIf(c, n);
		else if (n.type === 'EachBlock') eachBlock(c, n);
		else if (n.type === 'SnippetBlock') {
			const el = owner && c.parent.get(owner);
			const id = kid(n, 'expression');
			const useless = id && str(id, 'name') === 'children' && kids(n, 'parameters').length === 0;
			if (el && ELEMENTS[el.type] && useless)
				c.report('no-useless-children-snippet', n, 'Found an unnecessary children snippet.');
		}
	});
	if (app) appImports(c);
}
