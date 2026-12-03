import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, validateConfig, readState, safeEqual, log } from './core.js';
import { enqueue, requestSync, recoverQueue } from './queue.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8765), HOST = process.env.HOST || '127.0.0.1';
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.gif':'image/gif' };
function send(res, code, data, type='application/json; charset=utf-8') { res.writeHead(code, { 'content-type': type, 'cache-control':'no-store' }); res.end(type.startsWith('application/json') ? JSON.stringify(data) : data); }
function readBody(req) { return new Promise((resolve, reject) => { let s=''; req.on('data', c => { s+=c; if (s.length > 1_000_000) reject(new Error('Payload muito grande')); }); req.on('end', () => { try { resolve(JSON.parse(s || '{}')); } catch { reject(new Error('JSON inválido')); } }); req.on('error', reject); }); }
const server = http.createServer(async (req,res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'GET' && url.pathname === '/') return send(res,200,fs.readFileSync(path.join(ROOT,'public/index.html'),'utf8'),'text/html; charset=utf-8');
  if (req.method === 'GET' && url.pathname.startsWith('/assets/')) { const p=path.join(ROOT,'assets',path.basename(url.pathname)); if(fs.existsSync(p)) return send(res,200,fs.readFileSync(p),mime[path.extname(p)]||'application/octet-stream'); }
  if (req.method === 'GET' && url.pathname.startsWith('/public/')) { const p=path.join(ROOT,'public',path.basename(url.pathname)); if(fs.existsSync(p)) return send(res,200,fs.readFileSync(p),mime[path.extname(p)]||'application/octet-stream'); }
  try {
    if (req.method === 'GET' && url.pathname === '/api/status') {
      validateConfig(config()); const c=config(), s=readState();
      const repos=c.repositories.map(r=>({ id:r.id,name:r.name||r.id,source:r.source,targetCount:r.targets.length,lastSync:s.jobs.find(j=>j.repoId===r.id && ['success','partial','error'].includes(j.status))||null }));
      return send(res,200,{ service:'RepoSyncer',version:'1.0.0',uptime:Math.floor(process.uptime()),repositories:repos,queue:s.jobs.filter(j=>['queued','running'].includes(j.status)).length,counts:{success:s.jobs.filter(j=>j.status==='success').length,partial:s.jobs.filter(j=>j.status==='partial').length,error:s.jobs.filter(j=>j.status==='error').length} });
    }
    if (req.method === 'GET' && url.pathname === '/api/jobs') return send(res,200,{jobs:readState().jobs.slice(0,100)});
    if (req.method === 'POST' && url.pathname.startsWith('/api/hooks/')) {
      const id=decodeURIComponent(url.pathname.slice('/api/hooks/'.length)), repo=config().repositories.find(r=>r.id===id);
      if(!repo) return send(res,404,{error:'Repositório desconhecido.'});
      if(!safeEqual(req.headers.authorization?.replace(/^Bearer\s+/i,''),repo.hookToken)) return send(res,401,{error:'Token inválido.'});
      const body=await readBody(req), refs=Array.isArray(body.refs)?body.refs.filter(x=>typeof x==='string').slice(0,100):[];
      const job=enqueue(id,'post-receive',refs); return send(res,202,{accepted:true,jobId:job.id,status:job.status});
    }
    const sync=url.pathname.match(/^\/api\/repos\/([^/]+)\/sync$/);
    if(req.method==='POST'&&sync){const job=requestSync(decodeURIComponent(sync[1])); return send(res,202,{accepted:true,jobId:job.id,status:job.status});}
    return send(res,404,{error:'Rota não encontrada.'});
  } catch(error) { log('request.error',{path:url.pathname,error:error.message}); return send(res,400,{error:error.message}); }
});
recoverQueue();
server.listen(PORT,HOST,()=>log('server.ready',{url:`http://${HOST}:${PORT}`}));
