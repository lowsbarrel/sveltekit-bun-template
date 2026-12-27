import type { Restriction } from './lint-rules';

const SPECS = '\\.spec\\.ts$|/testing\\.ts$';
const CORE = '/packages/core/src/.*\\.ts$';
const LOG_CALL =
	"CallExpression[callee.object.name='log'][callee.property.name=/^(info|warn|error)$/]";
const FIELDS_CALL = `:matches(${LOG_CALL}, CallExpression[callee.name='withSpan'])`;
const RESERVED = '/^(time|level|event|service|trace_id|span_id)$/';

export const RESTRICTIONS: Restriction[] = [
	{
		exclude: SPECS,
		selector: `${LOG_CALL}:matches([arguments.0.type!='Literal'], [arguments.0.value!=/^[a-z][a-z0-9_]*$/])`,
		message:
			'A log event name is a snake_case string literal: branch at the call site so every event is greppable.'
	},
	{
		exclude: SPECS,
		selector: `${LOG_CALL} > ObjectExpression > :matches(Property[key.name=${RESERVED}], Property[key.value=${RESERVED}], SpreadElement[argument.property.name='log'])`,
		message:
			'time, level, event, service, trace_id and span_id are stamped by the logger: name the field after what it holds, and list fields instead of spreading a .log object.'
	},
	{
		exclude: SPECS,
		selector: `${FIELDS_CALL} > ObjectExpression > Property[key.name=/^(address|ip|ipAddress|email|phone|userAgent|payload|label|path|url|message|description|text|body|headers|name)$/]`,
		message:
			'Log and span fields carry ids, codes and counts, never addresses, names, URLs or content: drop the value or log an id, a code or a size under a specific key.'
	},
	{
		exclude: SPECS,
		selector: `${FIELDS_CALL} > ObjectExpression > Property:matches([key.name='id'], [key.type='Literal'])`,
		message:
			'Log and span fields name ids specifically (userId, orderId) and are never quoted: a bare id cannot be correlated, a quoted key escapes these checks.'
	},
	{
		selector: `${LOG_CALL} > ObjectExpression > Property[key.name='error']:matches([value.type=/^(Literal|TemplateLiteral)$/], [value.callee.name='String'], [value.property.name='message'])`,
		message:
			'A log `error` field holds the caught Error so the logger keeps its name, code, stack and cause: pass the value, not a string.'
	},
	{
		selector: `:matches(CatchClause[param=null], CallExpression[callee.property.name='catch'] > ArrowFunctionExpression[params.length=0]) ${LOG_CALL}`,
		message: 'A catch that logs binds the error and passes it as `error`.'
	},
	{
		exclude: SPECS,
		selector:
			"CatchClause ThrowStatement > NewExpression[callee.name='AppError'][arguments.length<3][arguments.0.value=/^(internal|unavailable)$/]",
		message:
			'A server-side AppError thrown from a catch carries the caught error: new AppError(code, message, { cause: error }).'
	},
	{
		exclude: SPECS,
		selector:
			"BinaryExpression[operator=/^[!=]==?$/] > MemberExpression[object.type!='ThisExpression'][property.name='message']",
		message:
			'Never branch on an error message: throw an AppError with a code, or a typed subclass, and check that.'
	},
	{
		files: '/(packages|apps)/[^/]+/src/',
		exclude: `/apps/[^/]+/src/env\\.ts$|${SPECS}`,
		selector:
			":matches(MemberExpression[object.name='process'][property.name='env'], MemberExpression[object.name='Bun'][property.name='env'])",
		message:
			'Only apps/*/src/env.ts reads the environment: declare the variable there and inject it.'
	},
	{
		files: CORE,
		exclude: SPECS,
		selector: 'ThrowStatement > NewExpression[callee.name=/^(Error|TypeError|RangeError)$/]',
		message:
			"Features throw AppError so the caller maps the code: a broken invariant is new AppError('internal', message)."
	},
	{
		files: CORE,
		exclude: SPECS,
		selector: "TSAsExpression[expression.name='input']",
		message:
			'Parse input before reading it with parse(schema, input): a cast lets unchecked keys through.'
	},
	{
		files: '/(packages|apps)/[^/]+/src/',
		exclude: SPECS,
		selector:
			":matches(TSAsExpression > AwaitExpression > CallExpression[callee.property.name='json'], TSAsExpression > CallExpression[callee.property.name='json'])",
		message:
			'Parse network JSON with a zod schema, never cast it: parse(schema, await response.json()) from @template/errors/parse.'
	},
	{
		files: '/packages/core/src/(.+/)?domain\\.ts$',
		selector:
			":matches(CallExpression[callee.object.name='Date'][callee.property.name='now'], NewExpression[callee.name='Date'][arguments.length=0], CallExpression[callee.name=/^(randomUUID|getRandomValues)$/], CallExpression[callee.property.name=/^(randomUUID|getRandomValues)$/], CallExpression[callee.object.name='Math'][callee.property.name='random'])",
		message:
			'Domain code is deterministic: take now, ids and random bytes as parameters from the service.'
	},
	{
		files: '/packages/core/src/(.+/)?service\\.ts$',
		selector: 'FunctionDeclaration[id.name=/^delete[A-Z]/]',
		message: 'Use cases that erase are named remove*, like the port methods they call.'
	},
	{
		files: '/packages/core/src/(.+/)?service\\.ts$',
		selector: 'ExportNamedDeclaration > FunctionDeclaration[id.name=/^(load|fetch|find)[A-Z]/]',
		message: 'Exported reads are named get* (one item), read* (content) or list* (a collection).'
	},
	{
		files: '/packages/core/src/(.+/)?ports\\.ts$',
		selector: ':matches(TSMethodSignature, TSPropertySignature)[key.name=/^delete/]',
		message: 'Port methods that erase are named remove*.'
	},
	{
		selector:
			'MemberExpression[object.name=/^(window|globalThis|self)$/][property.name=/^(localStorage|sessionStorage)$/]',
		message:
			'No browser storage: state lives on the server or in the URL. Keep it in $state or a URL search param read from page.url.searchParams.'
	},
	{
		selector:
			"UnaryExpression[operator='void'] > CallExpression[callee.property.name!='catch']:matches([callee.object.name='ports'], [callee.object.object.name='ports'])",
		message:
			"`void` hides a rejected port call from no-floating-promises: await it, or chain .catch((error) => log.warn('event', { error }))."
	}
];
