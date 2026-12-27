import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';

const GATE = join(import.meta.dirname, 'gate-lock.ts');

function gate(command: string) {
	const dir = mkdtempSync(join(tmpdir(), 'template-gate-'));
	onTestFinished(() => {
		rmSync(dir, { recursive: true, force: true });
	});
	const env = { ...process.env, TMPDIR: dir, REPO_GATE_LOCK: '' };
	return {
		dir,
		start: () => Bun.spawn(['bun', GATE, command], { env, stdout: 'pipe', stderr: 'pipe' })
	};
}

it('passes the exit code on, frees the slot and lets a nested gate through', async () => {
	const { dir, start } = gate(`bun ${GATE} 'echo nested; exit 3'`);
	const run = start();
	expect(await new Response(run.stdout).text()).toBe('nested\n');
	expect(await run.exited).toBe(3);
	expect(readdirSync(dir)).toEqual([]);
});

it('waits while both slots are held and takes over the one of a dead holder', async () => {
	const { dir, start } = gate('echo done');
	for (const slot of [0, 1])
		writeFileSync(join(dir, `repo-gate-${slot}.lock`), `${process.pid}\nheld`);
	const run = start();
	const reader = run.stderr.getReader();
	const { value } = await reader.read();
	expect(new TextDecoder().decode(value)).toContain('waiting for a free slot');
	const gone = Bun.spawnSync(['true']).pid;
	writeFileSync(join(dir, 'repo-gate-1.lock'), `${gone}\ndead`);
	expect(await run.exited).toBe(0);
	expect(readdirSync(dir)).toEqual(['repo-gate-0.lock']);
});
