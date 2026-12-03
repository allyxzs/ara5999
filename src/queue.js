import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config, readState, writeState, repoById, git, log, DATA_DIR } from './core.js';

let running = false;
const now = () => new Date().toISOString();
function changeJob(id, patch) { const s = readState(); const j = s.jobs.find(x => x.id === id); if (j) Object.assign(j, patch); writeState(s); return j; }
export function enqueue(repoId, reason = 'hook', refs = []) {
  if (!repoById(repoId)) throw new Error('Repositório não encontrado na configuração.');
  const s = readState();
  const recent = s.jobs.find(j => j.repoId === repoId && j.status === 'queued');
  if (recent) { recent.refs = [...new Set([...(recent.refs || []), ...refs])]; recent.updatedAt = now(); writeState(s); return recent; }
  const job = { id: crypto.randomUUID(), repoId, reason, refs, status: 'queued', createdAt: now(), targets: [] };
  s.jobs.unshift(job); s.jobs = s.jobs.slice(0, 300); writeState(s); log('job.queued', { jobId: job.id, repoId }); void drain(); return job;
}
async function run(job) {
  const repo = repoById(job.repoId); if (!repo) throw new Error('Repositório removido da configuração.');
  changeJob(job.id, { status: 'running', startedAt: now() });
  const results = [];
  try {
    const mirrorDir = path.join(DATA_DIR, 'mirrors', `${repo.id}.git`);
    fs.mkdirSync(path.dirname(mirrorDir), { recursive: true });
    if (!fs.existsSync(path.join(mirrorDir, 'HEAD'))) await git(['clone', '--mirror', repo.source, mirrorDir]);
    else { await git(['remote', 'set-url', 'origin', repo.source], mirrorDir); await git(['fetch', '--prune', 'origin'], mirrorDir); }
    for (const target of repo.targets) {
      const started = Date.now();
      try {
        await git(['push', '--mirror', target.url], mirrorDir);
        results.push({ name: target.name || target.url, status: 'success', durationMs: Date.now() - started });
        changeJob(job.id, { targets: [...results] }); log('target.synced', { repoId: repo.id, target: target.name || target.url });
      } catch (error) {
        results.push({ name: target.name || target.url, status: 'error', durationMs: Date.now() - started, error: error.message.slice(0, 800) });
        changeJob(job.id, { targets: [...results] }); log('target.failed', { repoId: repo.id, target: target.name || target.url, error: error.message });
      }
    }
    const failed = results.some(r => r.status === 'error');
    changeJob(job.id, { status: failed ? 'partial' : 'success', finishedAt: now() });
  } catch (error) { changeJob(job.id, { status: 'error', error: error.message, finishedAt: now() }); }
}
async function drain() {
  if (running) return; running = true;
  try { while (true) { const job = readState().jobs.find(j => j.status === 'queued'); if (!job) break; await run(job); } }
  finally { running = false; if (readState().jobs.some(j => j.status === 'queued')) void drain(); }
}
export function recoverQueue() { const s = readState(); for (const j of s.jobs) if (j.status === 'running') { j.status = 'queued'; j.recoveredAt = now(); } writeState(s); void drain(); }
export function requestSync(repoId) { return enqueue(repoId, 'manual'); }
