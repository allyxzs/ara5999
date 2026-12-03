import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG_PATH, config, validateConfig, git, log } from './core.js';
import { requestSync } from './queue.js';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const [cmd,id,arg]=process.argv.slice(2);
async function main(){
 if(cmd==='validate'){validateConfig(config());console.log(`Configuração válida: ${config().repositories.length} repositório(s).`);return;}
 if(cmd==='sync'){if(!id)throw new Error('Uso: npm run sync -- <repo-id>');const j=requestSync(id);console.log(`Sincronização enfileirada: ${j.id}`);return;}
 if(cmd==='install-hook'){
   if(!id||!arg)throw new Error('Uso: npm run install-hook -- <repo-id> <caminho-do-bare-repo>');
   const repo=config().repositories.find(r=>r.id===id);if(!repo)throw new Error(`ID não encontrado: ${id}`);
   const bare=path.resolve(arg), hooks=path.join(bare,'hooks');if(!fs.existsSync(path.join(bare,'HEAD')))throw new Error('O caminho informado não parece ser um repositório Git bare.');
   fs.mkdirSync(hooks,{recursive:true});const hook=path.join(hooks,'post-receive'), endpoint=process.env.REPOSYNCER_URL||'http://127.0.0.1:8765';
   const script=`#!/bin/sh\nREFS=$(cat | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const refs=s.trim().split('\\n').filter(Boolean).map(l=>l.split(' ')[2]);process.stdout.write(JSON.stringify({refs}))})")\ncurl -fsS --max-time 5 -X POST '${endpoint}/api/hooks/${id}' -H 'Authorization: Bearer ${repo.hookToken}' -H 'Content-Type: application/json' --data "$REFS" >/dev/null || echo 'RepoSyncer: evento não recebido; use a sincronização manual.' >&2\nexit 0\n`;
   fs.writeFileSync(hook,script,{mode:0o755});console.log(`Hook post-receive instalado em ${hook}`);return;
 }
 throw new Error('Comando: validate | sync | install-hook');
}
main().catch(e=>{console.error(`Erro: ${e.message}`);process.exitCode=1;});
