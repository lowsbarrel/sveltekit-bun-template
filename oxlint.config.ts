import { RESTRICTIONS } from './scripts/lint-restrictions.ts';
import { defineConfig } from 'oxlint';

const ADAPTER_SDKS = ['@opentelemetry/**'];

const SDK_IMPORTS = {
	group: ADAPTER_SDKS,
	message:
		'SDKs live in packages/adapters behind a port in packages/core: import the SDK there and inject the port.'
};

const TOOLING = ['scripts/**', '**/e2e/**'];

const TOOLING_AND_SPECS = [...TOOLING, '**/*.spec.ts'];

const EFFICIENCY_RULES = [
	'no-array-concat-in-loop',
	'no-array-sort-for-min-max',
	'no-await-in-promise-methods',
	'no-duplicate-if-branches',
	'no-duplicate-logical-operands',
	'no-duplicate-loops',
	'no-duplicate-set-values',
	'no-loop-iterable-mutation',
	'no-mismatched-map-key',
	'no-single-promise-in-promise-methods',
	'no-unnecessary-array-flat-depth',
	'no-unnecessary-array-splice-count',
	'no-unnecessary-await',
	'no-unnecessary-boolean-comparison',
	'no-unnecessary-slice-end',
	'no-unnecessary-splice',
	'no-unnecessary-string-trim',
	'no-unused-array-method-return',
	'no-useless-boolean-cast',
	'no-useless-coercion',
	'no-useless-collection-argument',
	'no-useless-compound-assignment',
	'no-useless-delete-check',
	'no-useless-fallback-in-spread',
	'no-useless-iterator-to-array',
	'no-useless-length-check',
	'no-useless-logical-operand',
	'no-useless-promise-resolve-reject',
	'no-useless-re-export',
	'no-useless-recursion',
	'no-useless-set-construction',
	'no-useless-spread',
	'no-useless-switch-case',
	'no-useless-template-literals',
	'prefer-array-find',
	'prefer-array-flat',
	'prefer-array-flat-map',
	'prefer-array-index-of',
	'prefer-array-some',
	'prefer-date-now',
	'prefer-direct-iteration',
	'prefer-flat-math-min-max',
	'prefer-includes',
	'prefer-iterator-to-array-at-end',
	'prefer-regexp-test',
	'prefer-set-has',
	'prefer-set-size',
	'prefer-single-array-predicate',
	'prefer-single-call',
	'prefer-structured-clone'
];

const NATIVE_UNICORN: Record<string, true> = Object.fromEntries(
	'no-await-in-promise-methods no-single-promise-in-promise-methods no-unnecessary-array-flat-depth no-unnecessary-array-splice-count no-unnecessary-await no-unnecessary-slice-end no-useless-collection-argument no-useless-fallback-in-spread no-useless-length-check no-useless-promise-resolve-reject no-useless-spread no-useless-switch-case prefer-array-find prefer-array-flat prefer-array-flat-map prefer-array-index-of prefer-array-some prefer-date-now prefer-includes prefer-regexp-test prefer-set-has prefer-set-size prefer-single-call prefer-structured-clone'
		.split(' ')
		.map((rule) => [rule, true])
);

const ESLINT_RECOMMENDED =
	'constructor-super for-direction getter-return no-async-promise-executor no-case-declarations no-class-assign no-compare-neg-zero no-cond-assign no-const-assign no-constant-binary-expression no-constant-condition no-control-regex no-debugger no-delete-var no-dupe-class-members no-dupe-else-if no-dupe-keys no-duplicate-case no-empty no-empty-character-class no-empty-pattern no-empty-static-block no-ex-assign no-extra-boolean-cast no-fallthrough no-func-assign no-global-assign no-import-assign no-invalid-regexp no-irregular-whitespace no-loss-of-precision no-misleading-character-class no-new-native-nonconstructor no-nonoctal-decimal-escape no-obj-calls no-prototype-builtins no-redeclare no-regex-spaces no-self-assign no-setter-return no-shadow-restricted-names no-sparse-arrays no-this-before-super no-unassigned-vars no-unreachable no-unsafe-finally no-unsafe-negation no-unsafe-optional-chaining no-unused-labels no-unused-private-class-members no-unused-vars no-useless-assignment no-useless-backreference no-useless-catch no-useless-escape no-with preserve-caught-error require-yield use-isnan valid-typeof';

const TS_STRICT_STYLISTIC =
	'no-array-constructor no-unused-expressions no-useless-constructor no-empty-function typescript/await-thenable typescript/no-array-delete typescript/no-base-to-string typescript/no-confusing-void-expression typescript/no-deprecated typescript/no-duplicate-enum-values typescript/no-duplicate-type-constituents typescript/no-dynamic-delete typescript/no-empty-object-type typescript/no-explicit-any typescript/no-extra-non-null-assertion typescript/no-extraneous-class typescript/no-floating-promises typescript/no-for-in-array typescript/no-generated-empty-object-type typescript/no-implied-eval typescript/no-invalid-void-type typescript/no-meaningless-void-operator typescript/no-misused-new typescript/no-misused-promises typescript/no-misused-spread typescript/no-mixed-enums typescript/no-non-null-asserted-nullish-coalescing typescript/no-non-null-asserted-optional-chain typescript/no-non-null-assertion typescript/no-redundant-type-constituents typescript/no-require-imports typescript/no-this-alias typescript/no-unnecessary-boolean-literal-compare typescript/no-unnecessary-condition typescript/no-unnecessary-template-expression typescript/no-unnecessary-type-arguments typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-constraint typescript/no-unnecessary-type-conversion typescript/no-unnecessary-type-parameters typescript/no-unsafe-argument typescript/no-unsafe-assignment typescript/no-unsafe-call typescript/no-unsafe-declaration-merging typescript/no-unsafe-enum-assignment typescript/no-unsafe-enum-comparison typescript/no-unsafe-function-type typescript/no-unsafe-member-access typescript/no-unsafe-return typescript/no-unsafe-unary-minus typescript/no-useless-default-assignment typescript/no-wrapper-object-types typescript/only-throw-error typescript/prefer-as-const typescript/prefer-literal-enum-member typescript/prefer-namespace-keyword typescript/prefer-promise-reject-errors typescript/prefer-reduce-type-parameter typescript/prefer-return-this-type typescript/related-getter-setter-pairs typescript/require-await typescript/triple-slash-reference typescript/unbound-method typescript/unified-signatures typescript/use-unknown-in-catch-callback-variable typescript/adjacent-overload-signatures typescript/array-type typescript/ban-tslint-comment typescript/class-literal-property-style typescript/consistent-generic-constructors typescript/consistent-indexed-object-style typescript/consistent-type-assertions typescript/consistent-type-definitions typescript/dot-notation typescript/no-confusing-non-null-assertion typescript/no-inferrable-types typescript/non-nullable-type-assertion-style typescript/prefer-find typescript/prefer-for-of typescript/prefer-function-type typescript/prefer-includes typescript/prefer-nullish-coalescing typescript/prefer-regexp-exec typescript/prefer-string-starts-ends-with';

const HOUSE =
	'no-console default-param-last no-shadow typescript/consistent-return typescript/consistent-type-exports typescript/consistent-type-imports typescript/no-import-type-side-effects typescript/no-unnecessary-qualifier typescript/no-useless-empty-export typescript/require-array-sort-compare array-callback-return default-case-last guard-for-in logical-assignment-operators no-caller no-constructor-return no-else-return no-eval no-extend-native no-implicit-coercion no-lonely-if no-new-func no-param-reassign no-promise-executor-return no-proto no-return-assign no-script-url no-self-compare no-sequences no-template-curly-in-string no-unneeded-ternary no-unreachable-loop no-useless-call no-useless-computed-key no-useless-concat no-useless-rename no-useless-return no-warning-comments object-shorthand operator-assignment prefer-arrow-callback prefer-exponentiation-operator prefer-numeric-literals prefer-object-has-own prefer-object-spread prefer-template radix symbol-description yoda template/no-undef-init';

const SVELTE_RECOMMENDED =
	'no-export-load-in-svelte-module-in-kit-pages no-inspect no-unnecessary-state-wrap prefer-svelte-reactivity prefer-writable-derived';

const SVELTE_HOUSE = 'no-conflicting-module-names prefer-derived-over-derived-by';

const errors = (names: string, prefix = '') =>
	Object.fromEntries(names.split(' ').map((rule) => [`${prefix}${rule}`, 'error' as const]));

const FETCH_GLOBAL = {
	name: 'fetch',
	message:
		'Outbound HTTP goes through packages/adapters/src/http behind a port in packages/core, never the global fetch.'
};

const STORAGE_GLOBALS = ['localStorage', 'sessionStorage'].map((name) => ({
	name,
	message:
		'No browser storage: state lives on the server or in the URL. Keep it in $state or a URL search param read from page.url.searchParams.'
}));

const KIT_IMPORTS = [
	{
		group: ['svelte/internal', 'svelte/internal/**'],
		message: 'svelte/internal is private to the compiler and changes without notice.'
	},
	{
		group: ['$lib', '$lib/**'],
		message: 'src/lib is imported as #lib/*.js (the app package.json subpath import), never $lib.'
	},
	{
		group: ['$env/**'],
		message: 'Env vars are declared in src/env.ts and read from $app/env/private, never $env.'
	},
	{
		group: ['svelte/store', '$app/stores'],
		message: 'Use runes ($state, $derived) and $app/state instead of stores.'
	}
];

const KIT_PATHS = [
	{
		name: '$app/navigation',
		importNames: ['invalidate', 'invalidateAll'],
		message: 'Reload page data with refreshAll() from $app/navigation.'
	}
];

export default defineConfig({
	plugins: ['typescript', 'unicorn', 'oxc', 'vitest'],
	jsPlugins: [
		'eslint-plugin-svelte',
		{ name: 'unicorn-js', specifier: 'eslint-plugin-unicorn' },
		'./scripts/lint-rules.ts'
	],
	categories: { correctness: 'off' },
	options: { typeAware: true },
	env: { builtin: true, browser: true, node: true },
	ignorePatterns: ['.agents/**', '.claude/**', '.semgrep/tests/**'],
	rules: {
		...errors(ESLINT_RECOMMENDED),
		...errors(TS_STRICT_STYLISTIC),
		...errors(HOUSE),
		...errors(
			'oxc/missing-throw oxc/const-comparisons oxc/uninvoked-array-callback unicorn/no-thenable unicorn/no-invalid-remove-event-listener vitest/no-focused-tests vitest/no-disabled-tests'
		),
		'unicorn/filename-case': ['error', { case: 'kebabCase' }],
		'unicorn/catch-error-name': ['error', { name: 'error', ignore: ['^caught$'] }],
		'typescript/ban-ts-comment': ['error', { minimumDescriptionLength: 10 }],
		'typescript/no-namespace': ['error', { allowDeclarations: true }],
		'typescript/restrict-plus-operands': [
			'error',
			{
				allowAny: false,
				allowBoolean: false,
				allowNullish: false,
				allowNumberAndString: false,
				allowRegExp: false
			}
		],
		'typescript/restrict-template-expressions': ['error', { allowNumber: true }],
		'typescript/return-await': ['error', 'error-handling-correctness-only'],
		'typescript/switch-exhaustiveness-check': [
			'error',
			{ considerDefaultExhaustiveForUnions: true, requireDefaultForNonUnion: true }
		],
		eqeqeq: ['error', 'always', { null: 'ignore' }],
		'max-depth': ['error', 4],
		'no-restricted-globals': ['error', FETCH_GLOBAL, ...STORAGE_GLOBALS],
		'no-restricted-imports': [
			'error',
			{ paths: KIT_PATHS, patterns: [SDK_IMPORTS, ...KIT_IMPORTS] }
		],
		'template/restricted-syntax': ['error', ...RESTRICTIONS],
		...Object.fromEntries(
			EFFICIENCY_RULES.map((rule) => [
				NATIVE_UNICORN[rule] ? `unicorn/${rule}` : `unicorn-js/${rule}`,
				'error' as const
			])
		)
	},
	overrides: [
		{
			files: ['**/*.ts'],
			rules: {
				...Object.fromEntries(
					'constructor-super getter-return no-class-assign no-const-assign no-dupe-class-members no-dupe-keys no-func-assign no-import-assign no-new-native-nonconstructor no-obj-calls no-redeclare no-setter-return no-this-before-super no-unreachable no-unsafe-negation no-with'
						.split(' ')
						.map((rule) => [rule, 'off' as const])
				),
				...errors('no-var prefer-const prefer-rest-params prefer-spread')
			}
		},
		{
			files: ['**/*.svelte'],
			rules: { 'no-inner-declarations': 'off', 'no-self-assign': 'off' }
		},
		{
			files: ['packages/errors/src/log.ts', 'scripts/**'],
			rules: { 'no-console': 'off' }
		},
		{
			files: ['packages/adapters/src/http/**', ...TOOLING_AND_SPECS],
			rules: { 'no-restricted-globals': ['error', ...STORAGE_GLOBALS] }
		},
		{
			files: ['packages/adapters/**', ...TOOLING_AND_SPECS],
			rules: { 'no-restricted-imports': ['error', { paths: KIT_PATHS, patterns: KIT_IMPORTS }] }
		},
		{
			files: ['**/*.spec.ts'],
			rules: { 'no-empty': ['error', { allowEmptyCatch: true }] }
		},
		{
			files: ['**/*.svelte'],
			rules: Object.fromEntries(
				'no-unsafe-assignment no-unsafe-argument no-unsafe-call no-unsafe-member-access no-unsafe-return no-unnecessary-condition no-confusing-void-expression prefer-nullish-coalescing no-redundant-type-constituents'
					.split(' ')
					.map((rule) => [`typescript/${rule}`, 'off' as const])
			)
		},
		{
			files: ['**/*.svelte', '**/*.svelte.ts'],
			rules: errors(SVELTE_RECOMMENDED, 'svelte/')
		},
		{
			files: ['**/*.svelte'],
			rules: errors(SVELTE_HOUSE, 'svelte/')
		}
	]
});
