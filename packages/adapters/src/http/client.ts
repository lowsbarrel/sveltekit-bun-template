import { clientSpan } from '../trace/http-client';

// The signal is not optional: a call to the outside without a deadline does not compile.
export function send(url: URL, init: RequestInit & { signal: AbortSignal }): Promise<Response> {
	return clientSpan(init.method ?? 'GET', url, new Headers(init.headers), (headers) =>
		fetch(url, { ...init, headers })
	);
}
