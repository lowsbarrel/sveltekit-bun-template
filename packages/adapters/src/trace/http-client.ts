import { context, propagation, SpanKind, SpanStatusCode } from '@opentelemetry/api';
import { withSpan } from './trace';

// The query and the user info of a URL carry tokens, so a span keeps only its origin and path.
export function clientSpan(
	method: string,
	url: URL,
	headers: Headers,
	call: (headers: Headers) => Promise<Response>
): Promise<Response> {
	return withSpan(
		`${method} ${url.host}`,
		{},
		async (span) => {
			span.setAttributes({
				'http.request.method': method,
				'url.full': `${url.origin}${url.pathname}`,
				'server.address': url.hostname
			});
			const outgoing = new Headers(headers);
			propagation.inject(context.active(), outgoing, {
				set: (carrier, name, value) => {
					carrier.set(name, value);
				}
			});
			const response = await call(outgoing);
			span.setAttribute('http.response.status_code', response.status);
			if (response.status >= 500) span.setStatus({ code: SpanStatusCode.ERROR });
			return response;
		},
		SpanKind.CLIENT
	);
}
