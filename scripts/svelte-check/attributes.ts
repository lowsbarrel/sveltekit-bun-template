import {
	type Node,
	attrValues,
	findAttr,
	hasShorthand,
	isShorthand,
	kid,
	kids,
	sameTokens,
	staticValue,
	str
} from './ast';
import type { Context } from './scope';

const EVENT_BASES =
	'copy cut paste compositionend compositionstart compositionupdate focus focusin focusout blur change beforeinput input reset submit invalid formdata load error beforetoggle toggle contentvisibilityautostatechange keydown keypress keyup abort canplay canplaythrough cuechange durationchange emptied encrypted ended loadeddata loadedmetadata loadstart pause play playing progress ratechange seeked seeking stalled suspend timeupdate volumechange waiting auxclick click contextmenu dblclick drag dragend dragenter dragexit dragleave dragover dragstart drop mousedown mouseenter mouseleave mousemove mouseout mouseover mouseup select selectionchange selectstart touchcancel touchend touchmove touchstart gotpointercapture pointercancel pointerdown pointerenter pointerleave pointermove pointerout pointerover pointerup lostpointercapture gamepadconnected gamepaddisconnected scroll scrollend resize wheel animationstart animationend animationiteration transitionstart transitionrun transitionend transitioncancel outrostart outroend introstart introend message messageerror visibilitychange beforematch cancel close fullscreenchange fullscreenerror';
const NO_CAPTURE = new Set(['mouseenter', 'mouseleave', 'gamepadconnected', 'gamepaddisconnected']);
const EVENT_NAMES = new Set(
	EVENT_BASES.split(' ').flatMap((b) =>
		NO_CAPTURE.has(b) ? [`on${b}`] : [`on${b}`, `on${b}capture`]
	)
);
const HANDLER_PHRASE: Record<string, string> = {
	ObjectExpression: 'object',
	ArrayExpression: 'array',
	ClassExpression: 'class',
	TemplateLiteral: 'string value'
};

function notFunctionHandler(c: Context, expr: Node | undefined) {
	if (!expr) return;
	const visited = new Set<Node>();
	let root = expr;
	while (root.type === 'Identifier' && !visited.has(root)) {
		visited.add(root);
		const v = c.scope.resolved.get(root);
		const id = v?.ids.length === 1 ? v.ids[0] : undefined;
		let decl = id && c.parent.get(id);
		while (decl && /Pattern|Property|RestElement/.test(decl.type)) decl = c.parent.get(decl);
		const init = decl?.type === 'VariableDeclarator' ? kid(decl, 'init') : undefined;
		if (!decl || !init || c.parent.get(decl)?.['kind'] !== 'const') break;
		root = init;
	}
	const value = root['value'];
	const literal =
		'regex' in root
			? 'regex value'
			: 'bigint' in root
				? 'bigint value'
				: value === null
					? undefined
					: `${typeof value} value`;
	const phrase = root.type === 'Literal' ? literal : HANDLER_PHRASE[root.type];
	if (phrase)
		c.report(
			'no-not-function-handler',
			expr,
			`Unexpected ${phrase} in event handler. Pass a function, e.g. \`() => ...\`.`
		);
}

export function dupeDirectives(c: Context, el: Node, type: string, rule: string, label: string) {
	const groups = new Map<string, { expr: Node | undefined; nodes: Node[] }[]>();
	for (const a of kids(el, 'attributes')) {
		if (a.type !== type) continue;
		const key = str(a, 'name') ?? '';
		const expr = kid(a, 'expression');
		const list = groups.get(key) ?? [];
		groups.set(key, list);
		const same = list.find((g) =>
			!g.expr || !expr ? g.expr === expr : sameTokens(c.source, g.expr, expr)
		);
		if (same) same.nodes.push(a);
		else list.push({ expr, nodes: [a] });
	}
	const dupes = [...groups].flatMap(([key, list]) =>
		list.flatMap(({ nodes }) => (nodes.length > 1 ? nodes.map((n) => ({ key, n, nodes })) : []))
	);
	for (const { key, n, nodes } of dupes) {
		const other = nodes[0] === n ? nodes[1] : nodes[0];
		const line = c.source.slice(0, other?.start ?? 0).split('\n').length;
		const message = `This \`${label}${key}\` directive is the same and duplicate directives in L${line}. Delete one of them.`;
		c.report(rule, n, message);
	}
}

function targetBlank(c: Context, el: Node, a: Node) {
	const { source } = c;
	if (str(a, 'name') !== 'target' || staticValue(a) !== '_blank') return;
	const rel = findAttr(el, 'rel', source);
	const tags = new Set(
		(rel ? attrValues(rel) : []).flatMap((v) =>
			v.type === 'Text' ? (str(v, 'data') ?? '').toLowerCase().split(' ') : []
		)
	);
	if (tags.has('noopener') && tags.has('noreferrer')) return;
	const attrs = kids(el, 'attributes');
	const external = attrs.some((h) => {
		const first =
			h.type === 'Attribute' && str(h, 'name') === 'href' ? attrValues(h)[0] : undefined;
		return first?.type === 'Text' && /^(?:\w+:|\/\/)/.test(str(first, 'data') ?? '');
	});
	const href = findAttr(el, 'href', source);
	const dynamic = href
		? attrValues(href).some((v) => v.type === 'ExpressionTag')
		: hasShorthand(el, 'href', source) ||
			attrs.some((b) => b.type === 'BindDirective' && str(b, 'name') === 'href');
	if (external || dynamic)
		c.report(
			'no-target-blank',
			a,
			'Using target="_blank" without rel="noopener noreferrer" is a security risk. Add rel="noopener noreferrer".'
		);
}

export function attribute(c: Context, el: Node, a: Node) {
	const aName = str(a, 'name') ?? '';
	const values = attrValues(a);
	const only = values.length === 1 ? kid(values[0] ?? a, 'expression') : undefined;
	const expr = kid(a, 'expression');
	const plain = a.type === 'Attribute' && !isShorthand(a, c.source);
	const sameName = (n: Node | undefined) => n?.type === 'Identifier' && str(n, 'name') === aName;
	if (plain) targetBlank(c, el, a);
	if (plain && sameName(only))
		c.report(
			'shorthand-attribute',
			a,
			'Expected shorthand attribute. Write `{name}` instead of `name={name}`.'
		);
	if (plain && EVENT_NAMES.has(aName))
		for (const v of values) notFunctionHandler(c, kid(v, 'expression'));
	const directive = a.type === 'BindDirective' || a.type === 'ClassDirective';
	const style = a.type === 'StyleDirective' && sameName(only);
	if (((directive && sameName(expr)) || style) && !isShorthand(a, c.source))
		c.report(
			'shorthand-directive',
			a,
			'Expected shorthand directive. Write `bind:name` instead of `bind:name={name}`.'
		);
	if (a.type === 'OnDirective') notFunctionHandler(c, expr);
}
