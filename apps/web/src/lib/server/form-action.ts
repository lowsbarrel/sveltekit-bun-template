import type { RequestEvent } from '@sveltejs/kit';
import { AppError } from '@template/errors/app-error';
import { failFrom } from '@template/errors/http';
import { container, type Container } from './container.js';

interface FormInput<E> {
	fields: Record<string, string>;
	form: FormData;
	event: E;
}

async function readForm(request: Request): Promise<FormData> {
	try {
		return await request.formData();
	} catch (error) {
		throw new AppError('invalid', 'the form body cannot be decoded', { cause: error });
	}
}

export function formAction<E extends RequestEvent, T>(
	run: (container: Container, input: FormInput<E>) => Promise<T | undefined>
) {
	return async (event: E) => {
		try {
			const form = await readForm(event.request);
			const fields: Record<string, string> = {};
			for (const [name, value] of form) if (typeof value === 'string') fields[name] = value;
			return (await run(container, { fields, form, event })) ?? { ok: true as const };
		} catch (error) {
			return failFrom(error);
		}
	};
}
