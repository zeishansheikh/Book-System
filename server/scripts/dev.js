import { spawn } from 'node:child_process';

const children = [];
let exiting = false;

function start(name, command, args) {
  const child = spawn(command, args, {
    stdio: 'inherit',
    env: process.env,
    shell: false,
  });
  children.push(child);

  child.on('exit', (code, signal) => {
    if (exiting) return;
    console.error(`[dev] ${name} exited (${signal || `code ${code}`}). Stopping remaining processes...`);
    shutdown(code ?? 1);
  });

  return child;
}

function shutdown(code = 0) {
  if (exiting) return;
  exiting = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(code), 300).unref();
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

start('server', process.execPath, ['server/index.js']);
start('vite', process.execPath, ['node_modules/vite/bin/vite.js']);

