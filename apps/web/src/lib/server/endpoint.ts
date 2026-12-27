import type { RequestEvent } from '@sveltejs/kit';
import { apiError } from '@template/errors/http';
import { container, type Container } from './container.js';

export function endpoint<E extends RequestEvent, T>(
	run: (container: Container, event: E) => Promise<T>
) {
	return async (event: E): Promise<Response> => {
		try {
			return Response.json(await run(container, event));
		} catch (error) {
			return apiError(error);
		}
	};
}
