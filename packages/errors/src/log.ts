import { redactUrls } from './redact';

export type LogLevel = 'info' | 'warn' | 'error';
export type LogFields = Record<string, unknown>;
export type LogRecord = { time: string; level: LogLevel; event: string } & LogFields;

type Sink = (level: LogLevel, record: LogRecord) => void;

const consoleSink: Sink = (level, record) => {
	console[level](record);
};

let sink: Sink = consoleSink;
let context: () => LogFields = () => ({});

export function jsonLineSink(_level: LogLevel, record: LogRecord): void {
	process.stderr.write(`${JSON.stringify(record)}\n`);
}

export function configureLog(options: { sink?: Sink; context?: () => LogFields }): void {
	sink = options.sink ?? consoleSink;
	context = options.context ?? (() => ({}));
}

export function logContext(): LogFields {
	return context();
}

const clean = (text: string): string =>
	redactUrls(text.replace(/\nparams:[\s\S]*?(?=\n\s+at |$)/, ''));

const KEPT = ['code', 'status', 'statusCode', 'fields'];
const PG_KEPT = ['constraint', 'table', 'column'];

function serialize(value: unknown): unknown {
	if (!(value instanceof Error)) return value;
	const out: LogFields = { name: value.name, message: clean(value.message) };
	for (const key of KEPT) {
		const kept: unknown = Reflect.get(value, key);
		if (kept !== undefined) out[key] = kept;
	}
	for (const key of PG_KEPT) {
		const kept: unknown = Reflect.get(value, key);
		if (typeof kept === 'string') out[key] = kept;
	}
	out['stack'] = value.stack && clean(value.stack);
	if (value instanceof AggregateError) out['errors'] = value.errors.map(serialize);
	if (value.cause !== undefined) out['cause'] = serialize(value.cause);
	return out;
}

export function spanSafe(error: unknown): { name: string; message: string; stack?: string } {
	if (!(error instanceof Error)) return { name: 'Error', message: clean(String(error)) };
	const { name, message, stack } = error;
	return { name, message: clean(message), ...(stack === undefined ? {} : { stack: clean(stack) }) };
}

// A client's address or device never reaches a log line.
const CLIENT_FIELDS = new Set(['ip', 'ipAddress', 'address', 'userAgent', 'user_agent']);
const RESERVED = new Set(['time', 'level', 'event', 'service', 'trace_id', 'span_id']);

function write(level: LogLevel, event: string, fields: LogFields = {}): void {
	const record: LogRecord = { time: new Date().toISOString(), level, event, ...context() };
	for (const [key, value] of Object.entries(fields)) {
		if (!CLIENT_FIELDS.has(key) && !RESERVED.has(key)) record[key] = serialize(value);
	}
	sink(level, record);
}

export const log = {
	info: (event: string, fields?: LogFields) => {
		write('info', event, fields);
	},
	warn: (event: string, fields?: LogFields) => {
		write('warn', event, fields);
	},
	error: (event: string, fields?: LogFields) => {
		write('error', event, fields);
	}
};
