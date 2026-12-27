import { closeSync, existsSync, openSync, readFileSync, unlinkSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Heavy gates (type checks, linters, test runs) take several GB each: they queue for a slot instead of swapping.
const SLOTS = 2;
const HELD = 'REPO_GATE_LOCK';
const command = process.argv.slice(2).join(' ');
const slots = Array.from({ length: SLOTS }, (_, slot) => join(tmpdir(), `repo-gate-${slot}.lock`));

const codeOf = (error: unknown) =>
	error instanceof Error && 'code' in error ? error.code : undefined;

function alive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return codeOf(error) === 'EPERM';
	}
}

function claim(path: string): boolean {
	for (;;) {
		try {
			const fd = openSync(path, 'wx');
			writeSync(fd, `${process.pid}\n${command}`);
			closeSync(fd);
			return true;
		} catch (error) {
			if (codeOf(error) !== 'EEXIST') throw error;
		}
		try {
			if (alive(Number(readFileSync(path, 'utf8').split('\n')[0]))) return false;
			unlinkSync(path);
		} catch (error) {
			if (codeOf(error) !== 'ENOENT') throw error;
		}
	}
}

if (process.env[HELD] !== '1') {
	let held = slots.find(claim);
	if (held === undefined) {
		const holders = slots.flatMap((path) => {
			try {
				return [readFileSync(path, 'utf8').replace('\n', ': ')];
			} catch {
				return [];
			}
		});
		process.stderr.write(`gate-lock: waiting for a free slot (${holders.join('; ')})\n`);
	}
	while (held === undefined) {
		await Bun.sleep(500);
		held = slots.find(claim);
	}
	const mine = held;
	process.on('exit', () => {
		if (existsSync(mine) && readFileSync(mine, 'utf8').startsWith(`${process.pid}\n`))
			unlinkSync(mine);
	});
}

// nosemgrep: bun-spawn-shell-injection -- the command is the script line package.json or lefthook.yml passes
const child = Bun.spawn(['sh', '-c', command], {
	stdio: ['inherit', 'inherit', 'inherit'],
	env: { ...process.env, [HELD]: '1' }
});
for (const signal of ['SIGINT', 'SIGTERM'] as const)
	process.on(signal, () => {
		child.kill(signal);
	});
process.exit(await child.exited);
