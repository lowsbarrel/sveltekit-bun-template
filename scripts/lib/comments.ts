export interface Comment {
	pos: number;
	text: string;
}

export function maskComments(code: string, comments: readonly Comment[]): string {
	let masked = '';
	let cursor = 0;
	for (const c of [...comments].sort((a, b) => a.pos - b.pos)) {
		if (c.pos < cursor) continue;
		masked += code.slice(cursor, c.pos) + c.text.replace(/[^\n]/g, ' ');
		cursor = c.pos + c.text.length;
	}
	return masked + code.slice(cursor);
}
