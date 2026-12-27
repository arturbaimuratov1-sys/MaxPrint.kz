import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const env = { ...process.env };
const port = Number(env.PORT || 8080);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT');
for (const name of ['CRM_PASSWORD', 'TELEGRAM_BOT_TOKEN', 'DEEPSEEK_API_KEY'])
  if (!env[name]?.trim()) throw Error('Missing ' + name);
if ((env.CRM_BOT_SECRET || '').length < 32) throw Error('CRM_BOT_SECRET must be at least 32 characters');
env.MAXPRINT_DIR ||= '/data';
env.BOT_DATA_DIR ||= '/data/bot';
env.CRM_URL = 'http://127.0.0.1:' + port;
const children = new Set();
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill('SIGTERM');
  if (children.size) {
    const timer = setTimeout(() => {
      for (const child of children) child.kill('SIGKILL');
    }, 8000);
    timer.unref();
  }
}
function launch(name, args) {
  const child = spawn(process.execPath, args, { env, stdio: 'inherit' });
  children.add(child);
  child.once('error', () => { children.delete(child); console.error(name + ' failed to start'); stop(1); });
  child.once('exit', (code, signal) => {
    children.delete(child);
    if (!stopping) {
      console.error(name + ' exited', code, signal);
      stop(1);
    }
  });
}
process.once('SIGTERM', () => stop(0));
process.once('SIGINT', () => stop(0));
launch('CRM', ['node_modules/next/dist/bin/next', 'start', '-H', '0.0.0.0', '-p', String(port)]);
let ready = false;
const deadline = Date.now() + 90000;
while (!stopping && Date.now() < deadline) {
  try {
    const response = await fetch(env.CRM_URL + '/api/health', { signal: AbortSignal.timeout(1000) });
    if (response.ok && (await response.json()).ok === true) { ready = true; break; }
  } catch {}
  await delay(1000);
}
if (!stopping) {
  if (ready) launch('Telegram bot', ['bot/run.mjs']);
  else { console.error('CRM readiness timeout'); stop(1); }
}
