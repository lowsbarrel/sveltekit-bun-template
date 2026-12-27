import { apiError } from '@template/errors/http';
import { log } from '@template/errors/log';
import { fail, json } from '@sveltejs/kit';
import { MAIL_API_KEY } from '$app/env/private';
import { endpoint } from '#lib/server/endpoint';
import { formAction } from '#lib/server/form-action';

declare function mask(value: string): string;
declare function signIn(input: unknown): Promise<{ id: string }>;
declare const connection: { id: string; apiKey: string | null; password: string };
declare const rows: { id: string; token: string }[];
type PageServerLoad = (event: { params: { id: string } }) => unknown;

export function GET() {
	const plain = connection.password;
	// ruleid: secret-response-taint
	return json({ id: connection.id, plain });
}

export function POST() {
	const key = MAIL_API_KEY;
	// ruleid: secret-response-taint
	log.info('key_read', { key });
	// ruleid: secret-response-taint
	if (key === '') return fail(400, { key });
	// ruleid: secret-response-taint
	if (key.startsWith('x')) return apiError({ detail: key });
	// ruleid: secret-response-taint
	return new Response(JSON.stringify({ apiKey: connection.apiKey }));
}

export const load: PageServerLoad = async () => {
	const hasKey = connection.apiKey !== null;
	if (!hasKey)
		// ruleid: secret-response-taint
		return { tokens: rows.map((token) => ({ id: token.id, value: token.token })) };
	// ruleid: secret-response-taint
	return { id: connection.id, password: connection.password, hasKey };
};

export const PATCH = endpoint(async () => {
	// ruleid: secret-response-taint
	return { id: connection.id, apiKey: connection.apiKey };
});

// ruleid: secret-response-taint
export const HEAD = endpoint(async () => ({ key: MAIL_API_KEY }));

export const actions = {
	signIn: formAction(async () => {
		// ok: secret-response-taint
		return signIn({ password: connection.password });
	}),
	// ok: secret-response-taint
	again: formAction(async () => signIn({ password: connection.password })),
	show: formAction(async () => {
		// ruleid: secret-response-taint
		return { password: connection.password };
	})
};

export function PUT() {
	// ok: secret-response-taint
	return json({
		id: connection.id,
		apiKeySet: connection.apiKey !== null,
		stored: Boolean(MAIL_API_KEY),
		hint: mask(connection.password)
	});
}

export async function connect(
	client: { request(): Promise<Response> },
	grant: { token: string; scopes: string[] }
) {
	const response = await client.request();
	const session = { password: connection.password, response };
	// ok: secret-response-taint
	log.warn('request_failed', { status: session.response.status, scopes: grant.scopes });
}
