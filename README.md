<p align="center">
  <img src="frontend/public/brasao.png" alt="Brasão da Escola Municipal Murillo Garcia Moreira" width="160">
</p>

<h1 align="center">DiárioMGM</h1>

<p align="center">
  Diário escolar da Escola Municipal Murillo Garcia Moreira (Rio Piracicaba, MG).<br>
  Cadastros, chamada, notas, boletim e histórico escolar em PDF.
</p>

O DiárioMGM é um sistema web feito para a coordenação e os professores da escola. A **coordenação** cadastra alunos, turmas e a equipe, corrige chamadas, controla o fechamento dos bimestres e emite os documentos. O **professor** faz a chamada e lança as notas das próprias turmas. Alunos e responsáveis não têm acesso.

**Versão atual:** [v1.0](https://github.com/LucasECota/diario-mgm/releases/tag/v1.0), com as notas da versão e o pacote para instalação.

Projeto da disciplina CSI410 – Engenharia de Software II (UFOP), de Lucas Emanuel Cota Carneiro. A cliente é Dalvelene Cota Carneiro, vice-diretora da escola.

> **Dados fictícios:** o sistema lida com menores de idade. Nunca use nomes ou dados reais de alunos em testes, exemplos, seeds ou commits. Todos os nomes que aparecem nas imagens abaixo são inventados.

## Sumário

- [Navegação em vídeo](#navegação-em-vídeo)
- [O que o sistema faz](#o-que-o-sistema-faz)
- [Telas](#telas)
- [Regras de negócio](#regras-de-negócio)
- [Limitações conhecidas](#limitações-conhecidas)
- [Como executar](#como-executar)
- [Como testar](#como-testar)
- [Tecnologias e arquitetura](#tecnologias-e-arquitetura)
- [Uso de IA](#uso-de-ia)

## Navegação em vídeo

### Entrar e percorrer o menu

![Animação: a coordenação digita login e senha e passa pelas páginas Equipe, Chamada, Notas, Períodos e Cadastros](docs/imagens/login-e-menu.gif)

### Cadastrar um aluno

![Animação: preenchimento de nome, nascimento, responsável e turma de um novo aluno, mensagem de cadastro realizado e busca pelo nome](docs/imagens/cadastro-de-aluno.gif)

### Fazer a chamada

![Animação: a professora escolhe a turma e a data, marca duas faltas, salva a chamada e abre o resumo com faltosos e presentes](docs/imagens/chamada.gif)

### Alterar uma nota de bimestre fechado

A professora envia o pedido, a coordenação aceita e a professora recebe o aviso com a resposta.

![Animação em três passos: a professora pede a alteração de uma nota com justificativa, a coordenação aceita o pedido em Períodos e a professora vê o aviso de que a nota foi alterada](docs/imagens/alteracao-de-nota.gif)

### Gerar o boletim

![Animação: a coordenação escolhe turma e aluna em Boletim e histórico, gera o boletim e o PDF é exibido](docs/imagens/boletim.gif)

## O que o sistema faz

### O que cada perfil pode fazer

| Página | Coordenação | Professor |
|---|---|---|
| Cadastros | Alunos, turmas, disciplinas e salas | Sem acesso |
| Equipe | Professores, coordenadores e turmas de cada professor | Sem acesso |
| Chamada | Consulta e corrige, com justificativa | Registra e consulta as das próprias turmas |
| Notas | Lança em qualquer turma; vê o ano todo; emite boletim e histórico | Lança nas próprias turmas e disciplinas; vê o ano todo nas suas disciplinas |
| Períodos | Fecha e reabre bimestres; aceita ou recusa pedidos | Vê a situação dos bimestres e acompanha os próprios pedidos |
| Meu perfil | Dados de acesso e permissões | Dados de acesso, permissões e turmas |

### Entrada

- Login com usuário e senha, com botão para mostrar ou ocultar a senha.
- A sessão vale por até 8 horas e termina ao fechar a aba do navegador ou ao clicar em **Sair**.
- O menu mostra só as páginas do perfil. Clicar no nome do usuário abre **Meu perfil**.

### Cadastros (coordenação)

- **Alunos:** nome, data de nascimento e responsável (os dois últimos opcionais). Todo aluno novo é matriculado em uma turma do ano letivo atual. A lista é separada por turma, e o botão **Histórico** gera o histórico escolar.
- **Turmas:** nome, ano letivo, turno (manhã ou tarde) e sala. O formulário oferece apenas as salas livres naquele ano e turno.
- **Disciplinas** e **Salas** (com capacidade).
- Todo cadastro pode ser editado, inativado, reativado ou, se não tiver histórico, excluído.

### Equipe (coordenação)

- Cadastro de professores (nome, disciplina, login e senha) e de coordenadores. O acesso é criado junto.
- Marcação das turmas de cada professor. Se a turma já tem professor naquela disciplina, o sistema pede confirmação e **transfere** a turma.
- Desativar uma pessoa bloqueia o acesso dela sem apagar nada.

### Chamada

- O professor escolhe turma, disciplina e data, e desmarca quem faltou (todos começam presentes). Há os botões **Todos presentes** e **Todos ausentes** e a busca por nome.
- Cada chamada salva pode ser aberta para ver quem faltou e quem estava presente.
- Só a coordenação corrige uma chamada salva, e a justificativa é obrigatória.

### Notas

- **Por disciplina:** lançamento da nota de cada bimestre e da recuperação, com o quadro da turma (bimestres, nota final, frequência e situação).
- **Ano todo:** a turma em todas as disciplinas, com frequência e situação no ano. Antes do quarto bimestre aparece a soma parcial.
- **Boletim e histórico** (coordenação): boletim em PDF de um aluno ou da turma toda, e histórico escolar em PDF de um aluno, com uma coluna por ano letivo.
- As listas têm busca, filtro por situação e ordenação pelo cabeçalho. Valores abaixo do mínimo aparecem em vermelho e sublinhados.

### Períodos

- Os quatro bimestres do ano, abertos ou fechados.
- Em bimestre fechado, o professor não altera a nota: ele envia um **pedido** com a nova nota e a justificativa. A coordenação vê o antes e o depois e usa **Aceitar** (a nota muda na hora) ou **Recusar** (o motivo é obrigatório).
- A resposta aparece como aviso para o professor até ele clicar em **Entendi**. A coordenação pode tirar da lista os pedidos já decididos.

## Telas

### Login

![Tela de login com o brasão e o nome da escola ao lado dos campos de login e senha](docs/imagens/login.png)

### Cadastros

![Página de cadastros na aba Alunos, com o formulário e a lista de alunos separada por turma](docs/imagens/cadastros-alunos.png)

![Página de cadastros na aba Turmas, com ano letivo, turno e sala de cada turma](docs/imagens/cadastros-turmas.png)

### Equipe

![Lista de professores com disciplina, turmas, login, situação e ações](docs/imagens/equipe.png)

### Chamada (professor)

![Lista de presença de uma turma com data, contador de presentes e uma caixa de seleção por aluno](docs/imagens/chamada.png)

### Notas por disciplina

![Formulário de lançamento de nota e quadro da turma com os quatro bimestres, nota final, frequência e situação](docs/imagens/notas-disciplina.png)

### Notas do ano todo

![Quadro do ano com a nota de cada disciplina, a frequência e a situação de cada aluno](docs/imagens/notas-ano.png)

### Períodos e pedidos de liberação

![Bimestres abertos e fechados e um pedido pendente aberto, com os botões Aceitar e Recusar](docs/imagens/periodos.png)

### Meu perfil (professor)

![Dados de acesso do professor, o que ele pode fazer e as turmas em que leciona](docs/imagens/perfil-professor.png)

### Documentos em PDF

| Boletim | Histórico escolar |
|---|---|
| ![Boletim em PDF de uma aluna fictícia, com notas por bimestre, nota do ano, resultado final e frequência](docs/imagens/boletim.png) | ![Histórico escolar em PDF com as notas, a frequência e o resultado de 2025 e 2026](docs/imagens/historico.png) |

## Regras de negócio

### Notas

- Quatro bimestres de 25 pontos, com até duas casas decimais. A nota do ano é a soma dos quatro.
- Só a nota final é arredondada (0,5 ou mais sobe).
- Aprovação em uma disciplina: nota final a partir de 60. Enquanto faltar bimestre, ela fica "em andamento".

### Recuperação

- Só existe para nota de bimestre abaixo de 15.
- Com 15 ou mais na recuperação, o bimestre fica valendo 15.
- Com menos de 15, vale a maior entre a nota do bimestre e a da recuperação.

### Frequência

- Conta por **dia**, somando todas as disciplinas: presença em qualquer chamada do dia vale o dia inteiro.
- O percentual é calculado sobre os dias com chamada registrada. O mínimo é de 75% (com 200 dias letivos no ano, isso corresponde a até 50 faltas).
- A frequência não muda a nota da disciplina; ela vale para o **resultado do ano**. O aluno é reprovado no ano se reprovar em uma disciplina ou, tendo nota para passar, ficar abaixo de 75%.
- Há uma chamada por turma e disciplina em cada dia, com no máximo 10 por turma no dia. A data não pode ser futura e precisa ser do ano letivo da turma.

### Períodos fechados

- Toda alteração de nota em bimestre fechado exige justificativa.
- Há no máximo um pedido pendente por aluno, disciplina e bimestre.

### Limites, turmas e salas

- Cada professor leciona em no máximo 6 turmas por ano letivo.
- Cada turma e disciplina tem um professor só.
- Uma sala recebe uma única turma ativa por ano letivo e turno.
- Cada aluno tem uma matrícula por ano letivo, que não é apagada quando o ano passa.
- As senhas têm no mínimo 6 caracteres e são guardadas com hash (scrypt).

### Exclusão e auditoria

- **Excluir** (só a coordenação, com confirmação) serve para cadastro feito por engano. Se o registro já tem histórico, o sistema recusa e sugere inativar ou desativar. As condições de cada tipo de cadastro estão no [LEIAME](LEIAME.md#histórias-implementadas).
- Lançamentos e correções de nota e de presença, fechamento de período, decisão de pedidos e exclusões ficam registrados em uma auditoria somente de inserção: o usuário de banco da aplicação não pode alterá-la nem apagá-la ([ADR-003](docs/adr/ADR-003.md)).

## Limitações conhecidas

**Não implementado**

- Alerta de frequência (H03): a frequência baixa só aparece destacada nas listas.
- Alocação de salas e horários (H06): existe apenas a sala fixa da turma, sem grade de horários. A capacidade da sala não é comparada com o número de alunos.
- Importação de planilhas e acesso de alunos ou responsáveis.
- Troca ou redefinição de senha, mesmo pela coordenação.
- Transferência de turma no mesmo ano letivo.
- Tela para consultar a auditoria (há só a rota `GET /historico/auditoria`).

**Comportamentos a conhecer**

- O histórico escolar de um **aluno inativo** sai sem as notas, só com frequência e resultado. Reative o aluno antes de emiti-lo.
- Se uma disciplina fica **sem professor** em uma turma, as notas dela deixam de aparecer nas telas, no boletim e no histórico até que um professor seja vinculado de novo. As notas continuam gravadas.
- A página **Períodos** usa o ano do calendário, enquanto as demais usam o ano letivo mais recente entre as turmas.
- No **Ano todo** do professor, a situação considera apenas as disciplinas dele.

**Operação e qualidade**

- Sem HTTPS, rotina de backup ou bloqueio após tentativas de login erradas: o sistema é para uso local.
- As telas não têm testes automatizados.
- A consulta dos pedidos de liberação lê tabelas de outros módulos, em desacordo com a regra de dependência da arquitetura.

## Como executar

Requisitos: Docker com Compose, cerca de 3 GB livres e as portas 8080, 3000 e 5433 disponíveis.

```bash
git clone https://github.com/LucasECota/diario-mgm.git
cd diario-mgm
cp .env.example .env   # opcional: há valores padrão de desenvolvimento
docker compose up -d --build
```

- Interface: <http://localhost:8080>
- API: <http://localhost:3000> (`GET /saude`; as demais rotas exigem login em `POST /acesso/login`)
- PostgreSQL: `localhost:5433` (usuário e senha em `.env.example`)

As migrations rodam sozinhas na subida da API. Para usar outras portas, defina `WEB_PORT`, `API_PORT` e `DB_PORT` no `.env`.

O primeiro acesso usa `GESTAO_LOGIN` e `GESTAO_SENHA` (padrão em `.env.example`). Fora do desenvolvimento, troque esses valores **antes da primeira subida**: a conta inicial só é criada se o login ainda não existir.

Para desligar: `docker compose stop`. Para apagar também os dados: `docker compose down -v`.

### Dados de demonstração

Com o sistema no ar, carregue a turma fictícia (5 alunos, notas dos quatro bimestres e uma chamada).

Linux, macOS ou Prompt de Comando do Windows:

```bash
docker compose exec -T api node --input-type=module < scripts/dados-ficticios.mjs
```

PowerShell:

```powershell
Get-Content -Raw -Encoding UTF8 scripts/dados-ficticios.mjs | docker compose exec -T api node --input-type=module
```

| Perfil | Login | Senha |
|---|---|---|
| Coordenação | `coordenacao` | `troque-esta-senha` |
| Professor | `prof.demo` | `professor123` |

As imagens deste README usam um conjunto fictício maior, criado só para as capturas; o script acima carrega um conjunto menor. O [LEIAME](LEIAME.md#como-testar-o-sistema) traz um roteiro de teste manual passo a passo.

## Como testar

Requisitos: Node.js 24 e o banco do Compose no ar. Ele também cria o banco `diario_teste`, usado só pelos testes, que apagam dados desse banco.

```bash
docker compose up -d db
cd backend
npm ci
set -a && . ../.env.example && set +a   # carrega DATABASE_URL e APP_DATABASE_URL
npm test
```

São 339 testes em 20 arquivos, com cerca de 97% das linhas do back-end cobertas. Eles verificam as regras de domínio, a API com um PostgreSQL real (Supertest), a auditoria somente de inserção e as regras de dependência da arquitetura. `npm run test:cobertura` gera o relatório em `backend/coverage`.

`npm run build` compila o TypeScript em `backend` e em `frontend`; na raiz, `npm test` e `npm run build` repetem esses comandos. O pipeline ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) compila e testa a cada pull request e a cada push na `main`.

## Tecnologias e arquitetura

| Parte | Tecnologias |
|---|---|
| Interface | React 19 com Vite, servida pelo nginx |
| API | Node.js 24, Express 5, TypeScript |
| Banco de dados | PostgreSQL 18 com Knex e pg |
| PDF | pdfmake |
| Testes e CI | Jest, Supertest, GitHub Actions |

As versões estão fixadas nos arquivos `package.json`.

O back-end é um monolito modular em camadas com API REST. Cada módulo, em `backend/src/modulos`, separa rotas, serviços, domínio e repositório:

| Módulo | Responsabilidade | Pode depender de |
|---|---|---|
| `acesso` | Login, senhas e perfis | nenhum outro |
| `cadastro` | Alunos, professores, turmas, disciplinas, salas, matrículas e vínculos | acesso |
| `frequencia` | Chamada e cálculo da frequência | cadastro, historico-auditoria, acesso |
| `avaliacao` | Notas, recuperação, situação e pedidos de alteração | cadastro, frequencia, historico-auditoria, acesso |
| `historico-auditoria` | Auditoria, períodos e exclusões | cadastro |
| `documentos` | Boletim e histórico em PDF | avaliacao, frequencia, historico-auditoria, cadastro |
| `alocacao` | Reservado, ainda sem código | cadastro, acesso |

Um teste automatizado falha se um módulo importar outro fora dessa lista ou se o domínio importar Express, Knex, pg ou pdfmake.

No restante do repositório, `frontend/src` contém a aplicação de página única (as páginas ficam em `telas`), `scripts` os dados de demonstração, `docker` a criação do banco de testes e `docs` as decisões e as imagens.

Decisões registradas:

- [ADR-001 — Tecnologia e reúso](docs/adr/ADR-001.md)
- [ADR-002 — Estilo arquitetural](docs/adr/ADR-002.md)
- [ADR-003 — Histórico do aluno e auditoria](docs/adr/ADR-003.md)

## Uso de IA

O código, os testes (inclusive a escolha dos casos de teste) e a documentação deste repositório foram produzidos com o Claude Code, como declarado nos pull requests a partir do incremento 1. As capturas de tela e as animações deste README também foram geradas com ele, a partir do sistema em execução com dados fictícios.
