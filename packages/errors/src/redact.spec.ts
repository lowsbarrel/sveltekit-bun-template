import { expect, it } from 'vitest';
import { redactUrls } from './redact';

it('strips credentials, query and fragment from every URL, whatever its scheme', () => {
	expect(
		redactUrls(
			'{"url":"https://svc:hunter2@api.example.com/v1?api_key=sk-123#x","db":"postgres://app:pw@db:5432/app"}'
		)
	).toBe('{"url":"https://api.example.com/v1","db":"postgres://db:5432/app"}');
});

it('drops what looks like a URL but cannot be read as one', () => {
	expect(redactUrls('GET http://user:pw@[bad failed')).toBe('GET [redacted] failed');
});
