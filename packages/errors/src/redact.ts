const REDACTED = '[redacted]';
const URL_PATTERN = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"']+/gi;

export function redactUrls(text: string): string {
	return text.replace(URL_PATTERN, (match) => {
		if (!URL.canParse(match)) return REDACTED;
		const url = new URL(match);
		url.username = '';
		url.password = '';
		url.search = '';
		url.hash = '';
		return url.toString();
	});
}
