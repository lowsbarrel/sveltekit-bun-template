import type { Mutant } from './mutants';

export type Numbered = Mutant & { id: number };

export const PROBE = '__mutant';

interface Switch {
	start: number;
	end: number;
	arms: Numbered[];
}

function wrap(arms: readonly Numbered[], original: string): string {
	const dropped = arms.find((arm) => arm.replacement === ';');
	if (dropped) return `{ if (!${PROBE}(${dropped.id})) { ${original} } }`;
	const choices = arms.map(({ id, replacement }) => `${PROBE}(${id}) ? ${replacement} : `);
	return `(${choices.join('')}(${original}))`;
}

function render(code: string, switches: readonly Switch[], from: number, to: number): string {
	let out = '';
	let at = from;
	for (const outer of switches) {
		if (outer.start < at) continue;
		const inner = switches.filter(
			(s) => s !== outer && s.start >= outer.start && s.end <= outer.end
		);
		const original = render(code, inner, outer.start, outer.end);
		out += code.slice(at, outer.start) + wrap(outer.arms, original);
		at = outer.end;
	}
	return out + code.slice(at, to);
}

// The prelude shares the first line with the code, so every other line keeps its number.
export function switched(code: string, mutants: readonly Numbered[]): string {
	const switches = [...Map.groupBy(mutants, (m) => `${m.start}:${m.end}`).values()]
		.flatMap((arms) => (arms[0] ? [{ start: arms[0].start, end: arms[0].end, arms }] : []))
		.toSorted((a, b) => a.start - b.start || b.end - a.end);
	const prelude = `const ${PROBE} = (id: number): boolean => (globalThis as { ${PROBE}?: (id: number) => boolean }).${PROBE}?.(id) ?? false;`;
	return prelude + render(code, switches, 0, code.length);
}
