import { defineEnvVars } from '@sveltejs/kit/env';
import { z } from 'zod';

const httpUrl = z.url({ protocol: /^https?$/ });

export const variables = defineEnvVars({
	OTEL_EXPORTER_OTLP_ENDPOINT: {
		schema: z
			.literal('')
			.transform(() => undefined)
			.or(httpUrl)
			.optional()
	},
	HEALTH_URLS: {
		schema: z
			.string()
			.default('')
			.transform((list) => list.split(',').flatMap((url) => url.trim() || []))
			.pipe(z.array(httpUrl.transform((url) => new URL(url))))
	}
});
