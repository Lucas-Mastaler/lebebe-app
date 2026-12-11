// Explicit DEV entry point. Does not load .env from another worktree.
import './register.mjs';
import { spawn } from 'node:child_process';
const [command, ...args] = process.argv.slice(2);
const commands = {
  'dev-perfis': ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', '3104'],
  dev: ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1', '--port', '3104'],
  build: ['node_modules/next/dist/bin/next', 'build'],
  test: ['node_modules/vitest/vitest.mjs', 'run'],
  typecheck: ['node_modules/typescript/bin/tsc', '--noEmit', '--incremental', 'false'],
  lint: ['node_modules/eslint/bin/eslint.js'],
};
if (!Object.hasOwn(commands, command)) throw new Error('DEV: comando desconhecido');
const child = spawn(process.execPath, [...commands[command], ...args], {
  cwd: process.cwd(), windowsHide: true, stdio: 'inherit',
  env: { ...process.env,
    NODE_ENV: command === 'build' ? 'production' : command === 'test' ? 'test' : 'development',
    LEBEBE_OFFLINE_TEST: command === 'test' ? '1' : '',
    LEBEBE_FONT_ASSETS: ['dev', 'dev-perfis', 'build'].includes(command) ? 'read-only' : '',
    NODE_OPTIONS: '--import=' + new URL('./register.mjs', import.meta.url).href,
    NEXT_TELEMETRY_DISABLED: '1',
    LEBEBE_PERFIS_EDITOR: command === 'dev-perfis' ? 'true' : '',
    LEBEBE_PERFIS_DEMO: command === 'dev-perfis' ? 'true' : '',
    LEBEBE_PERFIS_ALVO_SINTETICO: process.env.LEBEBE_PERMISSOES_ESCOPO ? process.env.LEBEBE_PERFIS_ALVO_SINTETICO ?? '' : '',
  },
});
child.on('error', () => { console.error('DEV: falha ao iniciar processo'); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
