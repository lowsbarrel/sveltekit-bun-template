import { withSpan } from '@template/adapters/trace/trace';
import { log } from '@template/errors/log';
import type { Span } from '@opentelemetry/api';
import { formAction } from '#lib/server/form-action';

declare function hash(value: string): string;
declare function kindOf(text: string): string;
declare function save(input: unknown): Promise<{ id: string }>;
declare const span: Span;
declare const kinds: Record<string, unknown>;
declare const message: { id: string; threadId: string; text: string };
declare const file: { id: string; name: string; path: string };
declare const user: { id: string; email: string };

export async function POST({ request }: { request: Request }) {
	const body = (await request.json()) as { title: string };
	// ruleid: log-content-taint
	log.info('note_created', { title: body.title });
	// ok: log-content-taint
	log.info('note_created', { titleLength: body.title.length });
}

export async function PUT(event: { request: Request }) {
	const form = await event.request.formData();
	// ruleid: log-content-taint
	log.warn('form_rejected', { form: Object.fromEntries(form) });
	// ok: log-content-taint
	log.info('form_seen', { fields: [...form.keys()].length });
}

export const actions = {
	default: formAction(async (_container, { fields, form }) => {
		// ruleid: log-content-taint
		log.info('note_saved', { title: fields['title'] });
		// ruleid: log-content-taint
		log.info('note_saved', { title: form.get('title') });
		const saved = await save(fields);
		// ok: log-content-taint
		log.info('note_saved', { noteId: saved.id });
	})
};

export async function readProvider(response: Response) {
	const body = await response.text();
	// ok: log-content-taint
	log.warn('provider_failed', { status: response.status, bytes: body.length });
}

export function record(email: string) {
	// ruleid: log-content-taint
	log.info('invite_sent', { email });
	// ruleid: log-content-taint
	log.warn('invite_slow', { to: email.slice(0, 80) });
	// ruleid: log-content-taint
	log.error('message_failed', { text: message.text });
	// ruleid: log-content-taint
	log.info('user_seen', { who: user.email });
	// ruleid: log-content-taint
	log.info('file_indexed', { name: file.name, at: file.path });
	// ruleid: log-content-taint
	span.setAttribute('app.recipient', email);
	// ruleid: log-content-taint
	withSpan('index', { file: file.name }, () => 1);

	// ok: log-content-taint
	log.info('message_failed', { messageId: message.id, threadId: message.threadId });
	// ok: log-content-taint
	log.info('user_seen', { userId: user.id, email: hash(user.email) });
	// ok: log-content-taint
	span.setAttribute('app.file_id', file.id);
	// ok: log-content-taint
	withSpan('index', { fileId: file.id, hasEmail: email !== '' }, () => 1);

	const kind = kindOf(message.text);
	if (kinds[kind] !== undefined) {
		// ok: log-content-taint
		log.info('message_kind', { kind });
	}
}
