import { expect, it } from 'vitest';
import { mutantsOf } from './mutants';
import { changedLines, touches } from './scope';

const DIFF = `diff --git a/a.ts b/a.ts
--- a/a.ts
+++ b/a.ts
@@ -3,0 +4,2 @@ function f() {
+	requireOwner(actor);
+	x();
@@ -10 +12 @@ function g() {
-	old();
+	fresh();
@@ -20,3 +22,0 @@ function h() {
-	gone();
diff --git a/old.ts b/old.ts
deleted file mode 100644
--- a/old.ts
+++ /dev/null
@@ -1,2 +0,0 @@
-requireOwner(a);
`;

it('reads the new-side line ranges of a zero-context diff, and untracked files whole', () => {
	expect(changedLines(DIFF, ['new.ts'])).toEqual(
		new Map([
			['new.ts', [[1, Infinity]]],
			[
				'a.ts',
				[
					[4, 5],
					[12, 12]
				]
			]
		])
	);
});

it('selects a mutation point when any line it spans changed', () => {
	const code = 'f(\n\ta ===\n\t\tb\n);\nrequireOwner(a);\n';
	const lines = (from: number, to: number) =>
		mutantsOf('a.ts', code)
			.filter((m) => touches(m, code, new Map([['a.ts', [[from, to]]]])))
			.map((m) => `${m.operator}:${m.line}`);
	expect(lines(3, 3)).toEqual(['flip-comparison:2']);
	expect(lines(4, 5)).toEqual(['drop-check:5']);
	expect(lines(4, 4)).toEqual([]);
});
