import { AppError } from '@template/errors/app-error';
import { configureLog, jsonLineSink, log, spanSafe, type LogFields } from '@template/errors/log';
import {
	context,
	createContextKey,
	isSpanContextValid,
	propagation,
	SpanKind,
	SpanStatusCode,
	trace,
	type Attributes,
	type Span
} from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { W3CTraceContextPropagator } from '@opentelemetry/core';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
	AlwaysOffSampler,
	BatchSpanProcessor,
	TracerProvider,
	type SpanProcessor
} from '@opentelemetry/sdk-trace';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';

const FIELDS = createContextKey('template.log.fields');
const RECORD_KEYS = new Set(['time', 'event', 'service', 'trace_id', 'span_id']);

function attributesOf(fields: LogFields, skip: ReadonlySet<string> = new Set()): Attributes {
	const attributes: Attributes = {};
	for (const [key, value] of Object.entries(fields)) {
		if (value === null || value === undefined || skip.has(key)) continue;
		attributes[key] =
			typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
				? value
				: JSON.stringify(value);
	}
	return attributes;
}

function fieldsIn(scope = context.active()): LogFields {
	return (scope.getValue(FIELDS) as LogFields | undefined) ?? {};
}

export function currentTrace(): { trace_id: string; span_id: string } | undefined {
	const ids = trace.getActiveSpan()?.spanContext();
	return ids && isSpanContextValid(ids)
		? { trace_id: ids.traceId, span_id: ids.spanId }
		: undefined;
}

function exportTo(endpoint: string): SpanProcessor {
	const url = `${endpoint.replace(/\/$/, '')}/v1/traces`;
	return new BatchSpanProcessor({ exporter: new OTLPTraceExporter({ url }) });
}

export function installTracing(
	service: string,
	options: { endpoint: string | undefined; processors?: SpanProcessor[] }
): () => Promise<void> {
	const spanProcessors = [
		...(options.endpoint ? [exportTo(options.endpoint)] : []),
		...(options.processors ?? [])
	];
	// Without a processor nothing leaves: unsampled spans keep their ids for the logs and skip the recording.
	const provider = new TracerProvider({
		resource: resourceFromAttributes({ [ATTR_SERVICE_NAME]: service }),
		spanProcessors,
		...(spanProcessors.length === 0 ? { sampler: new AlwaysOffSampler() } : {})
	});
	trace.setGlobalTracerProvider(provider);
	context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
	propagation.setGlobalPropagator(new W3CTraceContextPropagator());
	configureLog({
		sink: (level, record) => {
			jsonLineSink(level, record);
			trace
				.getActiveSpan()
				?.addEvent(record.event, attributesOf(record, RECORD_KEYS), new Date(record.time));
		},
		context: () => ({ service, ...currentTrace(), ...fieldsIn() })
	});
	if (options.endpoint)
		log.info('trace_export_enabled', { endpoint: new URL(options.endpoint).origin });
	return () => provider.shutdown();
}

function finish(span: Span, error?: unknown): void {
	if (error !== undefined && !(error instanceof AppError && error.status < 500)) {
		const safe = spanSafe(error);
		span.recordException(safe);
		span.setStatus({ code: SpanStatusCode.ERROR, message: safe.message });
	}
	span.end();
}

// Every log line written inside `work` carries the fields of the spans around it.
export function withSpan<T>(
	name: string,
	fields: LogFields,
	work: (span: Span) => Promise<T>,
	kind: SpanKind = SpanKind.INTERNAL
): Promise<T> {
	const scope = context.active();
	return trace
		.getTracer('template')
		.startActiveSpan(
			name,
			{ attributes: attributesOf(fields), kind },
			scope.setValue(FIELDS, { ...fieldsIn(scope), ...fields }),
			async (span) => {
				try {
					const result = await work(span);
					finish(span);
					return result;
				} catch (error) {
					finish(span, error);
					throw error;
				}
			}
		);
}

export function serverSpan(
	method: string,
	route: string | null,
	serve: (respond: (status: number) => void) => Promise<Response>
): Promise<Response> {
	return withSpan(
		`${method} ${route ?? 'unmatched'}`,
		{ route },
		(span) => {
			span.setAttribute('http.request.method', method);
			if (route !== null) span.setAttribute('http.route', route);
			return serve((status) => {
				span.setAttribute('http.response.status_code', status);
				if (status >= 500) span.setStatus({ code: SpanStatusCode.ERROR });
			});
		},
		SpanKind.SERVER
	);
}
