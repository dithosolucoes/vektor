# VektorFunnel

Plataforma completa de arquitetura, simulação, CRM vivo, automação (Maestro) e operação de funis em **9 níveis hierárquicos**:

`Dono / Holding → Empresa → Marca → Produto → Funil → Zona → Nó → Subfunil → Peça`

## Recursos principais

- **256 tipos de nós no catálogo** (98 originais + 158 estendidos), cada um com card visual próprio, dimensões customizadas e especificações editáveis persistidas.
- **Maestro Ativo** com execução real de:
  - `business_hours_gate` com fuso horário real (`America/Sao_Paulo` por padrão, configurável por nó);
  - `frequency_cap` (teto real de envios por 24h e 7 dias);
  - `human_approval_gate` com fila persistida, botões **Aprovar e executar** / **Recusar** e badge âmbar de pendências no botão **Operação**;
  - Bloqueio automático de **LGPD / opt-out** antes de qualquer envio outbound.
- **Webhooks & adaptadores nativos**: Hotmart, Kiwify, Stripe, WhatsApp Cloud/Evolution, Meta Lead Ads, além de normalização nativa para Typeform/Tally, Resend/SendGrid, Bling/Tiny ERP (NF-e), Melhor Envio/Correios, Asaas e Zendesk/Intercom.
- **Empacotamento ZIP completo**: importação/exportação de funis e ecossistema macro-micro com capas, peças e ativos sem incluir PII.
- **Central de Produção & Cérebro**: saúde do servidor, RBAC (`owner`, `manager`, `sales`, `viewer`), backups automáticos, deploys GitHub/Vercel e QA de páginas.

## Modos de persistência

O modo ativo é reportado em `GET /api/health` e `GET /api/v1/production/health`:

1. **PostgreSQL + Prisma (produção):** defina `DATABASE_URL` no ambiente e execute:
   ```bash
   npx prisma generate
   npx prisma db push
   ```
   O schema em `prisma/schema.prisma` cobre todos os domínios (incluindo `nodeSpec`, `automationConfig`, `MaestroJob.approval` e campos de supressão LGPD).
2. **Arquivo local (`local-file`, preview/dev):** quando `DATABASE_URL` não está definida, os dados são salvos em `data/*.json` (ignorados pelo `.gitignore` para nunca versionar dados locais no GitHub).

## Segurança e autenticação

- **Fail-closed automático em produção:** quando `NODE_ENV=production`, todas as rotas protegidas exigem autenticação (`Bearer` API Key ou sessão válida) automaticamente, mesmo se `API_REQUIRE_AUTH` não for configurada manualmente.
- Para liberar apenas em ambiente local isolado atrás de proxy autenticado, existe a flag explícita `ALLOW_UNAUTHENTICATED_PROD="true"`.
- No primeiro uso, configure o dono pelo formulário inicial de claim (`POST /api/v1/auth/claim-owner`) ou defina `ADMIN_PASSCODE` no servidor.
- Todas as chaves externas (`WHATSAPP_*`, `STRIPE_*`, `HOTMART_*`, `KIWIFY_*`, `META_*`, `GOOGLE_ADS_*`, `GEMINI_API_KEY`, `SESSION_SECRET`) ficam exclusivamente no servidor. Veja `.env.example`.

## Rodando localmente

```bash
npm install
cp .env.example .env
npm run dev
```

O servidor inicia em `http://localhost:3000`.

## Build, testes e verificação

```bash
npm run lint     # TypeScript strict (tsc --noEmit)
npm test         # Suíte Vitest completa
npm run build    # Build Vite para produção
npm start        # Sobe o servidor Node.js em produção (porta 3000)
```

## Deploy em produção

1. Configure `NODE_ENV=production`, `DATABASE_URL`, `SESSION_SECRET` e as chaves de integrações reais desejadas no painel de segredos do provedor (Cloud Run, Railway, Render ou VPS).
2. Rode `npm run build` no pipeline de build e `npm start` como comando de inicialização.
3. Configure o health check para `GET /api/health`.
4. Garanta que o diretório `data/` não esteja versionado no Git (já protegido pelo `.gitignore`).
