export interface Restriction {
	selector: string;
	message: string;
	files?: string;
	exclude?: string;
}
interface Context {
	options: Restriction[];
	filename: string;
	report(descriptor: { node: unknown; message: string }): void;
}

// Bun frees nothing while oxlint calls the rules in one long turn: memory would grow with every file.
const FILES_PER_COLLECTION = 200;
let linted = 0;

const applies = ({ files, exclude }: Restriction, path: string): boolean =>
	(files === undefined || new RegExp(files).test(path)) &&
	(exclude === undefined || !new RegExp(exclude).test(path));

const restrictedSyntax = {
	meta: { schema: false },
	create: (context: Context) => {
		if (++linted % FILES_PER_COLLECTION === 0) Bun.gc(true);
		const path = context.filename.replaceAll('\\', '/');
		return Object.fromEntries(
			context.options
				.filter((restriction) => applies(restriction, path))
				.map(({ selector, message }) => [
					selector,
					(node: unknown) => {
						context.report({ node, message });
					}
				])
		);
	}
};

const noUndefInit = {
	create: (context: Context) => ({
		"VariableDeclaration[kind!='const'] > VariableDeclarator[init.type='Identifier'][init.name='undefined']":
			(node: unknown) => {
				context.report({ node, message: "It's not necessary to initialize to undefined." });
			}
	})
};

export default {
	meta: { name: 'template' },
	rules: { 'restricted-syntax': restrictedSyntax, 'no-undef-init': noUndefInit }
};
