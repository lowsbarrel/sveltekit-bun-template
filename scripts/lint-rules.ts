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

const applies = ({ files, exclude }: Restriction, path: string): boolean =>
	(files === undefined || new RegExp(files).test(path)) &&
	(exclude === undefined || !new RegExp(exclude).test(path));

const restrictedSyntax = {
	meta: { schema: false },
	create: (context: Context) => {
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
