import { describe, expect, it } from 'vitest';
import { checkSvelte } from './check-svelte';

const UI = 'packages/ui/src/fixture.svelte';
const APP = 'apps/web/src/lib/fixture.svelte';
const PAGE = 'apps/web/src/routes/fixture/+page.svelte';
const ts = (body: string, markup: string) =>
	`<script lang="ts">\n${body}\n</script>\n\n${markup}\n`;
const props = "let { a, items }: { a: string; items: string[] } = $props();\nconst id = 'x';";

const CASES: [rule: string, file: string, source: string, count: number][] = [
	['block-lang', UI, '<script>\n\tlet a = $state(1);\n</script>\n\n{a}\n', 1],
	['block-lang', UI, ts('', '<p>x</p>\n<style lang="scss"></style>'), 1],
	['button-has-type', UI, ts('', '<button>x</button>\n<button type="foo">y</button>'), 2],
	[
		'no-bind-value-on-checkable-inputs',
		UI,
		ts(
			"let v = $state('');",
			'<input type="checkbox" bind:value={v} />\n<input type="radio" bind:value={v} />'
		),
		2
	],
	[
		'no-target-blank',
		UI,
		ts(
			'',
			'<a href="https://x.com" target="_blank">x</a>\n<a href="https://x.com" target="_blank" rel="noopener noreferrer">y</a>'
		),
		1
	],
	['shorthand-attribute', UI, ts(props, '<p id={id}>{a}{items}</p>\n<p {id}></p>'), 1],
	['shorthand-directive', UI, ts("let value = $state('');", '<input bind:value={value} />'), 1],
	['no-at-html-tags', UI, ts(props, '{@html a}{items}{id}'), 1],
	['no-at-debug-tags', UI, ts(props, '{@debug a}{items}{id}'), 1],
	['no-dupe-else-if-blocks', UI, ts(props, '{#if a}1{:else if a}2{:else if items}3{/if}{id}'), 1],
	[
		'no-dupe-on-directives',
		UI,
		ts('function go() {}', '<div on:click={go} on:click={go} role="none"></div>'),
		2
	],
	['no-dupe-style-properties', UI, ts('', '<div style="color: red; color: blue"></div>'), 2],
	[
		'no-dupe-use-directives',
		UI,
		ts('function act(node: HTMLElement) {\n\treturn node;\n}', '<div use:act use:act></div>'),
		2
	],
	[
		'no-dom-manipulating',
		UI,
		ts(
			'let el: HTMLElement;\nfunction go() {\n\tel.remove();\n}',
			'<div bind:this={el} onfocus={go}></div>'
		),
		1
	],
	['no-not-function-handler', UI, ts('', `<button type="button" onclick={'x'}>s</button>`), 1],
	['no-object-in-text-mustaches', UI, ts('', '{[1]}'), 1],
	['no-raw-special-elements', UI, ts('', '<options></options>'), 1],
	[
		'no-shorthand-style-property-overrides',
		UI,
		ts('', '<div style="margin-top: 1px; margin: 0"></div>'),
		1
	],
	['no-unknown-style-directive-property', UI, ts('', '<div style:colr="red"></div>'), 1],
	['no-useless-children-snippet', UI, ts('', '<div>{#snippet children()}y{/snippet}</div>'), 1],
	['no-useless-mustaches', UI, ts('', `{'hello'}`), 1],
	['require-each-key', UI, ts(props, '{#each items as item}{item}{/each}{a}{id}'), 1],
	['valid-each-key', UI, ts(props, '{#each items as item (a)}{item}{/each}{id}'), 1],
	['valid-prop-names-in-kit-pages', PAGE, ts('let { data, foo } = $props();', '{data}{foo}'), 1],
	['valid-prop-names-in-kit-pages', APP, ts('let { data, foo } = $props();', '{data}{foo}'), 0],
	['no-unused-props', UI, ts('let { a }: { a: string; b: number } = $props();', '{a}'), 1],
	['prefer-const', UI, ts('let count = $state(0);', '{count}'), 1],
	[
		'prefer-const',
		UI,
		ts(
			'let open = $state(false);',
			'<button type="button" onclick={() => (open = !open)}>{open}</button>'
		),
		0
	],
	['valid-compile', UI, ts('', '<img src="x" />'), 1],
	['valid-style-parse', UI, '<p>x</p>\n\n<style>\n\tp {\n\t\tcolor: red\n</style>\n', 1],
	['no-unused-svelte-ignore', UI, ts('', '<!-- svelte-ignore a11y_autofocus -->\n<div>x</div>'), 1],
	[
		'no-inline-styles',
		APP,
		ts('', '<div style="color: red"></div>\n<p style:color="red">x</p>'),
		2
	],
	['no-inline-styles', UI, ts('', '<div style="color: red"></div>'), 0],
	['no-restricted-html-elements', APP, ts('', '<table></table>\n<svg></svg>'), 2],
	['no-restricted-html-elements', UI, ts('', '<table></table>\n<input type="text" />'), 0],
	[
		'no-restricted-html-elements',
		APP,
		ts('', '<main><h1>a</h1><p><a href="/">b</a></p></main>'),
		0
	],
	[
		'no-restricted-html-elements',
		APP,
		ts("const kind = 'hidden';", '<input />\n<input type={kind} />\n<input type="hidden" />'),
		2
	],
	['no-restricted-imports', APP, ts("import { Dialog } from 'any-ui';", '<Dialog.Root />'), 1],
	['no-restricted-imports', UI, ts("import { Dialog } from 'any-ui';", '<Dialog.Root />'), 0],
	[
		'no-restricted-imports',
		APP,
		ts(
			"import '@template/ui/app.css';\nimport { onMount } from 'svelte';\nimport { page } from '$app/state';\nimport { a } from '#lib/a.js';\nimport B from './b.svelte';\nonMount(a);",
			'<B {page} />'
		),
		0
	],
	[
		'no-at-html-tags',
		UI,
		ts(
			props,
			'<!-- check-svelte-ignore no-at-html-tags -- escaped upstream -->\n{@html a}{items}{id}'
		),
		0
	],
	[
		'no-validity-disabled-submit',
		UI,
		ts(
			'',
			`<Button type="submit" disabled={!form.valid}>a</Button>\n<Button type="submit" disabled={!canSave}>b</Button>\n<button type="submit" disabled={items.length === 0}>c</button>\n<Button type="submit" disabled={name.trim() === ''}>d</Button>`
		),
		4
	],
	[
		'no-validity-disabled-submit',
		UI,
		ts(
			'',
			'<Button type="submit" disabled={pending}>a</Button>\n<Button type="submit" disabled={state.pending !== null}>b</Button>\n<Button type="submit" {disabled}>c</Button>\n<Button type="button" disabled={!valid}>d</Button>'
		),
		0
	],
	[
		'no-implicit-form-reset',
		APP,
		ts(
			'let { a }: { a: string } = $props();\nlet pending = $state(false);',
			'<form use:enhance={() => { pending = true; }}><Field name="a" value={a} /></form>\n<form use:enhance={() => async ({ update }) => { await update(); }}><Field name="a" value={a} /></form>\n<form use:enhance={() => async ({ update }) => { await update({ reset: false }); }}><Field name="a" value={a} /></form>\n<form use:enhance={() => async ({ result }) => { pending = result.type === "x"; }}><Field name="a" value={a} /></form>\n<form use:enhance={imported}><Field name="a" value={a} /></form>'
		),
		2
	],
	[
		'no-implicit-form-reset',
		UI,
		ts(
			'let { a }: { a: string } = $props();\nlet picked = $state([]);\nlet open = $state(false);',
			'<form use:enhance><Picker bind:state={picked} /></form>\n<form use:enhance>{@render row()}</form>\n<form use:enhance><input type="hidden" name="a" value={a} /><input type="radio" name="b" value={a} /><Option value={a} /><Button type="submit" name="c" value={a} /><Dialog bind:open /></form>\n{#snippet row()}<select name="a" value={a}></select>{/snippet}'
		),
		2
	],
	[
		'no-implicit-form-reset',
		APP,
		ts(
			'let { data } = $props();\nconst { form, enhance } = superForm(data.form);',
			'<form use:enhance><Field name="a" bind:value={$form.a} /></form>'
		),
		0
	],
	[
		'no-untracked-prop-seed',
		UI,
		ts(
			"import { untrack } from 'svelte';\nlet { a }: { a: string } = $props();\nlet x = $state(untrack(() => a));\nlet y = $state(String(untrack(() => a)));\nconst seed = untrack(() => a);\nlet z = $state(seed);\nconst kept = untrack(() => a);\nconst w = $derived(kept);\nlet v = $derived(a);\n// svelte-ignore state_referenced_locally\nlet u = $state(a);",
			'{x}{y}{z}{w}{v}{u}'
		),
		4
	],
	[
		'no-untracked-prop-seed',
		UI,
		ts(
			"import { untrack } from 'svelte';\nlet { a }: { a: string } = $props();\n// check-svelte-ignore no-untracked-prop-seed -- create form keeps typed input\nlet x = $state(untrack(() => a));",
			'{x}'
		),
		0
	],
	[
		'no-stale-repost',
		APP,
		ts(
			'let { data } = $props();\nconst note = $derived(data.note);',
			'<form method="POST"><input type="hidden" name="body" value={note.body} /><Field name="title" /></form>\n<form method="POST"><input type="hidden" name="a" value={note.a} /><input type="hidden" name="b" value={note.b} /></form>\n<form method="POST">{#each Object.entries(note) as [name, value] (name)}<input type="hidden" {name} {value} />{/each}</form>'
		),
		3
	],
	[
		'no-stale-repost',
		APP,
		ts(
			"let { data } = $props();\nlet draft = $state('');",
			'<form method="POST"><input type="hidden" name="id" value={data.id} /><Field name="title" bind:value={draft} /></form>\n<form method="POST"><input type="hidden" name="done" value={!data.done} /><Button type="submit" name="go" value="1" /></form>\n<form method="POST"><input type="hidden" name="updatedAt" value={data.updatedAt} /><input type="hidden" name="a" value={data.a} /><Field name="title" /></form>\n<form><input type="hidden" name="sort" value={data.sort} /><Field name="q" /></form>\n<form method="POST" action="?/create"><input type="hidden" name="kind" value={data.kind} /><Field name="title" /></form>\n<form method="POST"><input type="hidden" name="draft" value={draft} /><Field name="title" /></form>'
		),
		0
	]
];

describe('check-svelte', () => {
	it.each(CASES)('%s in %s (case %#)', (rule, file, source, count) => {
		expect(checkSvelte(file, source).filter((f) => f.rule === rule)).toHaveLength(count);
	});

	it('reports nothing for a clean component', () => {
		const source = ts(props, '<p {id}>{a}</p>\n{#each items as item (item)}{item}{/each}');
		expect(checkSvelte(UI, source)).toEqual([]);
	});

	it('flags an ignore that suppresses nothing', () => {
		const source = ts('', '<!-- check-svelte-ignore no-at-html-tags -->\n<p>x</p>');
		expect(checkSvelte(UI, source)).toMatchObject([
			{
				rule: 'unused-ignore',
				message: 'check-svelte-ignore no-at-html-tags suppresses nothing - delete it'
			}
		]);
	});
});
