import { expect, it } from 'vitest';
import { AppError, FieldError, type AppErrorCode } from './app-error';

const CODES: AppErrorCode[] = [
	'unauthorized',
	'forbidden',
	'not_found',
	'conflict',
	'invalid',
	'too_large',
	'rate_limited',
	'unavailable',
	'internal'
];

it('treats only a server-side failure as the incident the app logs and masks', () => {
	const hidden = CODES.filter((code) => new AppError(code, 'boom').status >= 500);
	expect(hidden).toEqual(['unavailable', 'internal']);
});

it('carries the root error it maps as its cause', () => {
	const root = new Error('socket closed');
	expect(new AppError('unavailable', 'down', { cause: root }).cause).toBe(root);
	expect(new FieldError({ name: 'taken' }, { cause: root }).cause).toBe(root);
	expect(new AppError('internal', 'boom').cause).toBeUndefined();
});
