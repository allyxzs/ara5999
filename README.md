<div align="center">
  <img src="assets/logo.png" alt="ARA 5999" width="300" />
  <h1>RepoSyncer</h1>
  <p><strong>Um push. Vários espelhos. Seu controle.</strong></p>
  <p>Daemon local para replicar branches e tags Git entre GitHub, GitLab, Codeberg e servidores próprios.</p>
  <img src="assets/demo.gif" alt="Demonstração do painel RepoSyncer" width="760" />
  <br />
  <img src="https://img.shields.io/badge/Node.js-20%2B-43853D?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 20+" />
  <img src="https://img.shields.io/badge/Git-mirror-F05032?style=flat-square&logo=git&logoColor=white" alt="Git mirror" />
  <img src="https://img.shields.io/badge/License-MIT-7c6cf2?style=flat-square" alt="MIT" />
</div>

## Visão geral

O RepoSyncer recebe eventos `post-receive`, coloca o trabalho em uma fila persistida e atualiza cada remoto em segundo plano. Se um destino falhar, os demais ainda recebem a tentativa; o histórico mostra sucesso, falha ou resultado parcial por destino.

![Prévia do painel de controle do RepoSyncer](assets/dashboard-preview.svg)

### O que já funciona

- Espelhamento Git com `push --mirror`: branches, tags e demais refs são replicadas.
- Hook `post-receive` instalável em repositórios bare; o hook apenas envia o evento, sem atrasar o push com a sincronização.
- Execuções enfileiradas, fila recuperada após reinício e histórico local das últimas 300 execuções.
- Destinos independentes e resultado individual por remoto.
- Painel web local com atualização automática, estado do daemon, repositórios e atividade.
- API HTTP para receber hooks, consultar atividade e solicitar sincronização manual.
- Docker Compose opcional, sem banco externo ou dependências npm.

> **Releases:** tags de release acompanham o espelhamento das refs Git. Notas de release e anexos enviados às páginas dos provedores não são copiados nesta versão.

## Como funciona

```mermaid
flowchart LR
    A[Push no repositório bare] --> B[Hook post-receive]
    B --> C[API local autenticada]
    C --> D[Fila persistida]
    D --> E[Clone mirror de origem]
    E --> F[GitHub · GitLab · Codeberg · NAS]
```

O daemon mantém um mirror bare de trabalho em `data/mirrors/`. A cada evento, busca a origem e envia as refs para cada destino configurado. O acesso aos remotos usa os mecanismos normais do Git (SSH agent, credential helper ou credenciais do ambiente).

## Configuração

Requer Node.js 20+ e Git disponível no `PATH`.

1. Copie `config/repos.example.json` para `config/repos.json`.
2. Para cada repositório, defina um `id` curto e único, a URL Git da origem, uma lista `targets` e um `hookToken` longo e aleatório.
3. Verifique a configuração e inicie o serviço:

```bash
npm run validate-config
npm start
```

O painel abre em `http://127.0.0.1:8765`. Por padrão, o serviço fica vinculado ao loopback. Configure autenticação SSH ou credential helpers para que a conta do sistema consiga ler a origem e enviar para todos os destinos.

### Conectar o hook

Instale o hook no diretório do repositório bare usado como origem:

```bash
npm run install-hook -- site-principal /srv/git/site.git
```

Na forma direta do executável, o comando é `node src/cli.js install-hook <repo-id> <caminho-bare>`. O hook requer `curl` e `node` no servidor Git. Para uma origem fora da mesma máquina, encaminhe o endpoint do RepoSyncer de forma segura e defina `REPOSYNCER_URL` antes de instalar o hook.

### Sincronização manual

```bash
npm run sync -- site-principal
```

### API

| Método | Rota | Uso |
|---|---|---|
| `GET` | `/api/status` | Estado do daemon e repositórios configurados |
| `GET` | `/api/jobs` | Histórico das execuções recentes |
| `POST` | `/api/repos/:id/sync` | Enfileira uma sincronização manual |
| `POST` | `/api/hooks/:id` | Recebe evento `post-receive` autenticado |

O endpoint de hook exige `Authorization: Bearer <hookToken>` e aceita `{ "refs": ["refs/heads/main"] }`. Restrinja o daemon à rede confiável; se for exposto remotamente, use HTTPS por meio de um proxy reverso e firewall.

## Docker

Prepare `config/repos.json` como descrito acima. Ajuste o bind de `/srv/git` no `docker-compose.yml` ao caminho de seus repositórios bare e execute `docker compose up -d --build`. O painel é publicado apenas em `127.0.0.1:8765`; `data/` persiste fila e mirrors entre reinicializações.

## Estrutura

```text
src/       servidor HTTP, fila assíncrona, CLI e utilitários Git
public/    painel responsivo
assets/    logo e imagens de demonstração
config/    exemplo de configuração (segredos locais ficam fora do Git)
data/     fila, histórico e mirrors locais
```

## Limites conhecidos

- O mirror envia todas as refs e pode sobrescrever ou remover refs no destino para que ele fique igual à origem. Use destinos dedicados a espelhamento.
- A replicação de objetos Git não copia issues, pull requests, configurações do provedor, notas de release ou anexos binários de releases.
- O hook é acionado por repositórios bare com suporte a hooks Git. A instalação requer acesso de escrita ao diretório `hooks/`.
- A fila é local ao processo e serializa as execuções; o estado e os jobs são guardados em JSON para recuperação após reinício.

## Licença

MIT — consulte [`LICENSE`](LICENSE).
