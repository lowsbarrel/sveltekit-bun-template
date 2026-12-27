import {
	type Node,
	findAttr,
	isHtml,
	isShorthand,
	kid,
	kids,
	programs,
	staticValue,
	str
} from './ast';
import type { Context } from './scope';

const UI_HOME = 'packages/ui is the home of every visible element';
const RESTRICTED: Record<string, true> = {
	button: true,
	label: true,
	select: true,
	textarea: true,
	details: true,
	dialog: true,
	table: true,
	thead: true,
	tbody: true,
	tfoot: true,
	tr: true,
	th: true,
	td: true,
	progress: true,
	svg: true
};
const APP_IMPORT = /^(?:[.#$]|svelte(?:\/|$)|@sveltejs\/kit(?:\/|$)|@template\/)/;

export function appRules(c: Context, el: Node) {
	if (!isHtml(el)) return;
	const name = str(el, 'name') ?? '';
	const type = name === 'input' ? findAttr(el, 'type', c.source) : undefined;
	const visibleInput = name === 'input' && (!type || staticValue(type) !== 'hidden');
	if (RESTRICTED[name] || visibleInput)
		c.report(
			'no-restricted-html-elements',
			el,
			`${UI_HOME}: render a component from packages/ui/src/components instead of a raw <${name}>${visibleInput ? ' (only a literal type="hidden" may stay raw)' : ''}.`
		);
	for (const a of kids(el, 'attributes')) {
		const directive = a.type === 'StyleDirective';
		const attribute =
			a.type === 'Attribute' && str(a, 'name') === 'style' && !isShorthand(a, c.source);
		if (directive || attribute)
			c.report(
				'no-inline-styles',
				a,
				`Found disallowed style ${directive ? 'directive' : 'attribute'}. ${UI_HOME}: style it there.`
			);
	}
}

export function appImports(c: Context) {
	for (const program of programs(c.root))
		for (const statement of kids(program, 'body')) {
			const from =
				statement.type === 'ImportDeclaration' ? kid(statement, 'source')?.['value'] : undefined;
			if (typeof from === 'string' && !APP_IMPORT.test(from))
				c.report(
					'no-restricted-imports',
					statement,
					`${UI_HOME}: wrap ${from} in a packages/ui component and import that, or move the logic to a .ts module.`
				);
		}
}
