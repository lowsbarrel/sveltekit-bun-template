import { OTEL_EXPORTER_OTLP_ENDPOINT } from '$app/env/private';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { sequence, type Handle } from '@sveltejs/kit/hooks';
import { currentTrace, installTracing, serverSpan } from '@template/adapters/trace/trace';
import { log } from '@template/errors/log';

export { handleError } from '@template/errors/http';

const stopTracing = installTracing('web', { endpoint: OTEL_EXPORTER_OTLP_ENDPOINT });
process.once('sveltekit:shutdown', () => void stopTracing().finally(() => process.exit(0)));

const HEALTH_ROUTE = '/api/health';

const handleTrace: Handle = ({ event, resolve }) => {
	const { method } = event.request;
	const started = Date.now();
	return serverSpan(method, event.route.id, async (respond) => {
		const done = (status: number) => {
			respond(status);
			if (event.route.id === HEALTH_ROUTE && status < 400) return;
			log.info('request', { method, status, ms: Date.now() - started });
		};
		try {
			const response = await resolve(event);
			done(response.status);
			const trace = currentTrace();
			if (trace) response.headers.set('x-request-id', trace.trace_id);
			return response;
		} catch (error) {
			done(isRedirect(error) || isHttpError(error) ? error.status : 500);
			throw error;
		}
	});
};

const SECURITY_HEADERS = {
	'x-content-type-options': 'nosniff',
	'x-frame-options': 'DENY',
	'referrer-policy': 'same-origin',
	'permissions-policy': 'camera=(), microphone=(), geolocation=()',
	'cross-origin-opener-policy': 'same-origin'
};

const handleHeaders: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
	if (event.url.protocol === 'https:')
		response.headers.set('strict-transport-security', 'max-age=31536000');
	if (!response.headers.has('cache-control'))
		response.headers.set('cache-control', 'private, no-store');
	return response;
};

export const handle = sequence(handleTrace, handleHeaders);
