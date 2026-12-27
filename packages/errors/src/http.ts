import { fail, type ActionFailure } from '@sveltejs/kit';
import type { HandleServerError } from '@sveltejs/kit/hooks';
import { AppError, FieldError, type AppErrorCode, type FieldCode } from './app-error';
import { log, logContext } from './log';

declare global {
	namespace App {
		interface Error {
			code: AppErrorCode;
			id?: string;
		}
	}
}

const CODE_BY_FRAMEWORK_STATUS: Record<number, AppErrorCode> = {
	401: 'unauthorized',
	403: 'forbidden',
	404: 'not_found',
	413: 'too_large'
};

const STATUS_TEXT: Record<number, string> = {
	400: 'Bad Request',
	401: 'Unauthorized',
	403: 'Forbidden',
	404: 'Not Found',
	409: 'Conflict',
	413: 'Content Too Large',
	429: 'Too Many Requests'
};

const CONNECTION_FAILURES: ReadonlySet<string> = new Set([
	'ECONNREFUSED',
	'ECONNRESET',
	'EHOSTUNREACH',
	'ENETUNREACH',
	'ENOTFOUND',
	'EAI_AGAIN',
	'ETIMEDOUT',
	'ConnectionRefused',
	'ConnectionClosed',
	'FailedToOpenSocket'
]);

function isUnavailable(error: unknown): boolean {
	for (let cause = error; cause instanceof Error; cause = cause.cause) {
		if (cause instanceof AppError && cause.code === 'unavailable') return true;
		const { code } = cause as { code?: unknown };
		if (typeof code === 'string' && CONNECTION_FAILURES.has(code)) return true;
	}
	return false;
}

function logFailure(error: unknown): string {
	const { trace_id: trace } = logContext();
	const id = typeof trace === 'string' ? trace : crypto.randomUUID();
	if (isUnavailable(error)) log.warn('unavailable', { errorId: id, error });
	else log.error('unhandled_error', { errorId: id, error });
	return id;
}

export const handleError: HandleServerError = (caught) => {
	switch (caught.kind) {
		case 'app':
			return { code: caught.error.code };
		case 'framework':
			return { code: CODE_BY_FRAMEWORK_STATUS[caught.error.status] ?? 'invalid' };
		case 'validation':
			return { code: 'invalid' };
		default: {
			const { error } = caught;
			if (error instanceof AppError && error.status < 500)
				return {
					status: error.status,
					message: STATUS_TEXT[error.status] ?? 'Error',
					code: error.code
				};
			const id = logFailure(error);
			return isUnavailable(error)
				? { status: 503, message: 'Service Unavailable', code: 'unavailable', id }
				: { status: 500, message: 'Internal error', code: 'internal', id };
		}
	}
};

interface Refusal {
	code: AppErrorCode;
	fields?: Record<string, FieldCode>;
	id?: string;
}

function refusal(error: unknown): { status: number; body: Refusal } {
	if (!(error instanceof AppError)) throw error;
	const { status, code } = error;
	if (status >= 500) return { status, body: { code, id: logFailure(error) } };
	return { status, body: error instanceof FieldError ? { code, fields: error.fields } : { code } };
}

export function failFrom(error: unknown): ActionFailure<Refusal> {
	const { status, body } = refusal(error);
	return fail(status, body);
}

export function apiError(error: unknown): Response {
	const { status, body } = refusal(error);
	return Response.json(body, { status });
}
