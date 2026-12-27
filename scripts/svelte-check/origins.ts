import { type Node, kid, kids, str, walk } from './ast';
import type { Analysis, Context, Variable } from './scope';

type Origin = 'loaded' | 'live' | 'none';

const PATTERNS: Record<string, true> = {
	Property: true,
	ObjectPattern: true,
	ArrayPattern: true,
	AssignmentPattern: true,
	RestElement: true
};

const calleeName = (n: Node | undefined) => {
	const c = n?.type === 'CallExpression' ? kid(n, 'callee') : undefined;
	if (c?.type === 'Identifier') return str(c, 'name');
	return c?.type === 'MemberExpression'
		? `${str(kid(c, 'object') ?? c, 'name')}.${str(kid(c, 'property') ?? c, 'name')}`
		: undefined;
};

const worst = (a: Origin, b: Origin): Origin =>
	a === 'live' || b === 'live' ? 'live' : a === 'loaded' || b === 'loaded' ? 'loaded' : 'none';

// loaded: computed from what load returned (data, props, their derivations); live: holds what the user edits.
export class Origins {
	private memo = new Map<Variable, Origin>();
	private renders: Node[] = [];
	private mutated = new Set<Variable>();
	private scope: Analysis;
	private parent: WeakMap<Node, Node>;
	constructor({ scope, parent, root }: Context) {
		this.scope = scope;
		this.parent = parent;
		walk(root, (n) => {
			if (n.type === 'RenderTag') this.renders.push(n);
			let target =
				calleeName(n) === 'Object.assign'
					? kids(n, 'arguments')[0]
					: n.type === 'AssignmentExpression'
						? kid(n, 'left')
						: n.type === 'UpdateExpression'
							? kid(n, 'argument')
							: n.type === 'BindDirective'
								? kid(n, 'expression')
								: undefined;
			while (target?.type === 'MemberExpression') target = kid(target, 'object');
			const v = target?.type === 'Identifier' ? scope.resolved.get(target) : undefined;
			if (v) this.mutated.add(v);
		});
	}

	of(n: Node | undefined): Origin {
		let found: Origin = 'none';
		if (n)
			walk(n, (id) => {
				const v = id.type === 'Identifier' ? this.scope.resolved.get(id) : undefined;
				if (v) found = worst(found, this.variable(v));
			});
		return found;
	}

	private variable(v: Variable): Origin {
		const known = this.memo.get(v);
		if (known !== undefined) return known;
		this.memo.set(v, 'none');
		const result = this.mutated.has(v) ? 'live' : this.origin(v);
		this.memo.set(v, result);
		return result;
	}

	private origin(v: Variable): Origin {
		let child = v.ids[0];
		let node = child && this.parent.get(child);
		let fallback: Node | undefined;
		while (node && child && PATTERNS[node.type]) {
			if (node.type === 'AssignmentPattern' && kid(node, 'left') === child)
				fallback = kid(node, 'right');
			child = node;
			node = this.parent.get(node);
		}
		if (!node) return 'none';
		if (node.type === 'VariableDeclarator') {
			const init = kid(node, 'init');
			const rune = calleeName(init);
			if (rune === '$props') return calleeName(fallback) === '$bindable' ? 'live' : 'loaded';
			if (rune === '$state' || rune === '$state.raw') return 'live';
			return this.of(init);
		}
		if (node.type === 'FunctionDeclaration' && kid(node, 'id') === child)
			return this.of(kid(node, 'body'));
		if (node.type === 'EachBlock' && kid(node, 'context') === child)
			return this.of(kid(node, 'expression'));
		if (node.type !== 'SnippetBlock' || kid(node, 'expression') === child) return 'none';
		const name = str(kid(node, 'expression') ?? node, 'name');
		return this.renders
			.filter((r) => calleeName(kid(r, 'expression')) === name)
			.flatMap((r) => kids(kid(r, 'expression') ?? r, 'arguments'))
			.reduce<Origin>((acc, arg) => worst(acc, this.of(arg)), 'none');
	}
}
