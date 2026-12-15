// Starts the whole system in one terminal: `npm run dev` from code/frontend.
//   1. The backends (API gateway + every service) in Docker, rebuilt from the code on the current branch,
//      waiting until they are healthy. Skip this with `npm run dev -- --no-backend`.
//   2. The dev server of every frontend, each output line prefixed with the frontend's name.
//      A frontend without node_modules gets `npm install` first.
// Ctrl+C stops the frontends; the backends keep running in Docker. `npm run down` stops the backends.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const here = import.meta.dirname;

if (!process.argv.includes('--no-backend')) {
	console.log('Starting the backends in Docker (the first build can take a few minutes)...');
	const backend = spawnSync('docker', ['compose', 'up', '-d', '--build', '--wait'], {
		cwd: join(here, '..', 'backend'),
		stdio: 'inherit',
		shell: true
	});
	if (backend.status !== 0) {
		console.log('\n\x1b[31mThe backends did not start. Is Docker Desktop running?\x1b[0m');
		console.log('The frontends start anyway, but they will say their service could not be reached.\n');
	} else {
		console.log('Backends are up: the API gateway is at http://localhost:3000\n');
	}
}

const frontends = [
	{ name: 'control-tower', port: 5173, colour: 35 },
	{ name: 'webshop', port: 5174, colour: 34 },
	{ name: 'warehouse', port: 5175, colour: 33 },
	{ name: 'dhl', port: 5176, colour: 31 },
	{ name: 'printz', port: 5177, colour: 36 },
	{ name: 'hong-kong', port: 5178, colour: 32 }
];

const width = Math.max(...frontends.map((frontend) => frontend.name.length));
const children = [];

function prefixed(frontend, stream) {
	const label = `\x1b[${frontend.colour}m${frontend.name.padEnd(width)} |\x1b[0m `;
	let rest = '';
	stream.on('data', (chunk) => {
		const lines = (rest + chunk).split(/\r?\n/);
		rest = lines.pop();
		for (const line of lines) if (line.trim()) process.stdout.write(label + line + '\n');
	});
}

for (const frontend of frontends) {
	const cwd = join(here, frontend.name);
	if (!existsSync(join(cwd, 'node_modules'))) {
		console.log(`${frontend.name}: installing packages first...`);
		spawnSync('npm', ['install'], { cwd, stdio: 'inherit', shell: true });
	}
	const child = spawn('npm', ['run', 'dev'], { cwd, shell: true });
	prefixed(frontend, child.stdout);
	prefixed(frontend, child.stderr);
	child.on('exit', (code) => console.log(`${frontend.name} stopped${code ? ` (exit code ${code})` : ''}`));
	children.push(child);
}

console.log('\nFrontends:');
for (const frontend of frontends) console.log(`  ${frontend.name.padEnd(width)}  http://localhost:${frontend.port}`);
console.log('\nPress Ctrl+C to stop them all.\n');

function stopAll() {
	for (const child of children) {
		if (child.exitCode !== null) continue;
		// With shell: true the dev server is a grandchild, so on Windows the whole process tree is killed
		if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f']);
		else child.kill('SIGTERM');
	}
	process.exit(0);
}

process.on('SIGINT', stopAll);
process.on('SIGTERM', stopAll);
