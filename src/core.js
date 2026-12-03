import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONFIG_PATH = process.env.REPOSYNCER_CONFIG || path.join(ROOT, 'config/repos.json');
export const DATA_DIR = process.env.REPOSYNCER_DATA || path.join(ROOT, 'data');
export const STATE_PATH = path.join(DATA_DIR, 'state.json');
export const config = () => JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
export const repoById = id => config().repositories.find(r => r.id === id);
export const readState = () => { try { return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8')); } catch { return { jobs: [] }; } };
export function writeState(state) { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2)); }
export const safeEqual = (a, b) => { const x = Buffer.from(String(a || '')); const y = Buffer.from(String(b || '')); return x.length === y.length && crypto.timingSafeEqual(x, y); };
export function git(args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.GIT_BIN || 'git', args, { cwd, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = ''; child.stdout.on('data', d => out += d); child.stderr.on('data', d => err += d);
    child.on('error', reject); child.on('close', code => code === 0 ? resolve(out.trim()) : reject(new Error(err.trim() || `git terminou com código ${code}`)));
  });
}
export function validateConfig(c) {
  if (!Array.isArray(c.repositories)) throw new Error('A propriedade repositories deve ser uma lista.');
  const ids = new Set();
  for (const r of c.repositories) {
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(r.id || '')) throw new Error(`ID inválido: ${r.id}`);
    if (ids.has(r.id)) throw new Error(`ID duplicado: ${r.id}`); ids.add(r.id);
    if (!r.source || !Array.isArray(r.targets) || !r.targets.length) throw new Error(`${r.id}: informe source e ao menos um target.`);
    if (r.targets.some(t => !t.url)) throw new Error(`${r.id}: todo destino precisa de url.`);
  }
  return true;
}
export const log = (event, details = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), event, ...details }));
