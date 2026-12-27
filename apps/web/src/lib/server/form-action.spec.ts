import type { RequestEvent } from '@sveltejs/kit';
import { FieldError } from '@template/errors/app-error';
import { expect, it } from 'vitest';
import { formAction } from './form-action.js';

const post = (body: BodyInit, headers: HeadersInit = {}) =>
	({
		request: new Request('http://localhost/', { method: 'POST', body, headers })
	}) as RequestEvent;

it('hands the text fields to the use case and answers ok when it returns nothing', async () => {
	const form = new FormData();
	form.set('title', 'Milk');
	form.set('photo', new File(['x'], 'x.png'));
	let seen: unknown;
	const action = formAction((_, { fields }) => {
		seen = fields;
		return Promise.resolve(undefined);
	});
	expect(await action(post(form))).toEqual({ ok: true });
	expect(seen).toEqual({ title: 'Milk' });
});

it('gives a refusal back to the form', async () => {
	const action = formAction(() => Promise.reject(new FieldError({ title: 'required' })));
	expect(await action(post(new FormData()))).toMatchObject({
		status: 400,
		data: { code: 'invalid', fields: { title: 'required' } }
	});
});

it('refuses a body that is not a form, instead of failing with a 500', async () => {
	const action = formAction(() => Promise.resolve(undefined));
	const broken = post('nonsense', { 'content-type': 'multipart/form-data; boundary=x' });
	expect(await action(broken)).toMatchObject({ status: 400, data: { code: 'invalid' } });
});
