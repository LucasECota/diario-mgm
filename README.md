# DiárioMGM

Sistema escolar da Escola Municipal Murillo Garcia Moreira: chamada, frequência, notas, boletim em PDF, alocação de salas e horários e histórico completo do aluno. Projeto da disciplina CSI410 – Engenharia de Software II (UFOP), de Lucas Emanuel Cota Carneiro.

Para instalar e testar, siga o [LEIAME](LEIAME.md).

**Situação:** cadastros com matrícula e vínculo de professor (H01), chamada por aula com correção pela gestão (H02) lançamento de notas com recuperação, fechamento de período e liberação (H04) boletim em PDF (H05) e histórico escolar (H07), com login por perfil. As decisões estão em [`docs/adr`](docs/adr).

### Regras implementadas

- Quatro bimestres de 25 pontos; só a nota final é arredondada (0,5 ou mais sobe).
- Abaixo de 15 no bimestre há recuperação: com 15 ou mais nela, o bimestre fica 15; com menos, vale a maior entre as duas notas.
- Aprovação com nota final 60 e frequência de 75% dos dias com chamada (ano de 200 dias letivos).
- Uma chamada por aula; presença em qualquer chamada do dia conta como o dia todo.
- Em período fechado, toda alteração de nota exige justificativa; o professor não altera direto: envia um pedido com a nova nota, e ela muda quando a coordenação aceita. A recusa exige um motivo, que o professor vê.

> **Dados fictícios:** o sistema lida com menores de idade. Nunca use nomes ou dados reais de alunos em testes, exemplos, seeds ou commits.

## Como executar

Requisitos: Docker com Compose.

```bash
cp .env.example .env   # opcional: há valores padrão de desenvolvimento
docker compose up --build
```

- Interface: <http://localhost:8080>
- API: <http://localhost:3000> (`GET /saude`; as demais rotas exigem login em `POST /acesso/login`)
- Primeiro acesso: `GESTAO_LOGIN` e `GESTAO_SENHA` do `.env` (padrão em `.env.example`; troque fora do desenvolvimento). A coordenação cadastra professores e coordenadores na página **Equipe**; ao cadastrar um professor, o login e a senha (mínimo de 6 caracteres) são criados junto.
- PostgreSQL: `localhost:5433` (usuário e senha em `.env.example`)

As migrations rodam sozinhas na subida da API.

## Como testar

Requisitos: Node.js 24 e o banco do Compose no ar (ele cria também o banco `diario_teste`, usado só pelos testes, que apagam dados da tabela `alunos`).

```bash
docker compose up -d db
cd backend
npm ci
set -a && . ../.env.example && set +a   # carrega DATABASE_URL e APP_DATABASE_URL
npm test
```

`npm run test:cobertura` gera o relatório de cobertura em `backend/coverage`.

Também: `npm run build` (compila o TypeScript) em `backend` e em `frontend`. Na raiz, `npm test` e `npm run build` repetem esses comandos. O pipeline (`.github/workflows/ci.yml`, job `testes`) faz o mesmo a cada pull request e a cada push na `main`.

Os testes cobrem: a regra de domínio do aluno (unidade), o cadastro e a listagem pela API com PostgreSQL real (Supertest), a auditoria somente de inserção (ADR-003) e as regras de dependência da arquitetura (domínio sem express, knex, pg ou pdfmake; módulos só importam os permitidos).

## Estrutura de pastas

```
backend/
  src/
    modulos/            # um módulo por pasta, cada um com rotas, servicos, dominio e repositorio
      cadastro/         # alunos, professores, turmas, disciplinas, salas, matrículas e vínculos (H01)
      frequencia/       # chamada e cálculo da frequência (H02)
      avaliacao/        # notas, recuperação e situação (H04)
      historico-auditoria/  # auditoria, períodos fechados e liberações
      acesso/           # login e perfis
      alocacao/         # vazio por enquanto
      documentos/       # boletim em PDF (H05): interface GeradorPdf e adaptador do pdfmake
    migrations/         # migrations do Knex (alunos; auditoria e usuário de banco sem UPDATE/DELETE)
    app.ts  servidor.ts  migrar.ts  config.ts
  tests/                # dominio, integracao, arquitetura
frontend/               # React + Vite (página única)
docs/adr/               # ADR-001 (tecnologia), ADR-002 (estilo), ADR-003 (auditoria)
docker/                 # script de criação do banco de testes
docker-compose.yml      # front-end, API e PostgreSQL
.github/workflows/      # pipeline de CI
```

Dependências permitidas entre módulos (sem ciclos): Documentos → Avaliação → Frequência → Histórico e auditoria → Cadastro → Acesso; Alocação → Cadastro. A lista completa está na seção 6 do documento de arquitetura.

## Stack

TypeScript, Node.js 24, Express 5, React 19 com Vite, PostgreSQL 18 com Knex e pg, pdfmake, Jest e Supertest, GitHub Actions. Versões fixadas nos `package.json`.
