# LEIAME – DiárioMGM

- **Sistema:** DiárioMGM
- **Cliente:** Dalvelene Cota Carneiro, vice-diretora da Escola Municipal Murillo Garcia Moreira
- **Equipe:** Lucas Emanuel Cota Carneiro
- **Disciplina:** CSI410 — Engenharia de Software II — 2026/2

## Acesso e instalação

Repositório: <https://github.com/LucasECota/diario-mgm>

**Requisitos:** um computador com [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows ou macOS) ou Docker com Compose (Linux), cerca de 3 GB livres em disco e internet na primeira execução. Portas 8080, 3000 e 5433 livres.

**Passo a passo:**

1. Instale o Docker e deixe-o aberto.
2. Baixe o projeto: `git clone https://github.com/LucasECota/diario-mgm.git` (ou baixe o ZIP pelo GitHub e extraia).
3. Entre na pasta: `cd diario-mgm`
4. Suba o sistema (a primeira vez leva alguns minutos):

   ```bash
   docker compose up -d --build
   ```

5. Carregue os dados fictícios de demonstração.

   Linux, macOS ou Prompt de Comando do Windows:

   ```bash
   docker compose exec -T api node --input-type=module < scripts/dados-ficticios.mjs
   ```

   PowerShell:

   ```powershell
   Get-Content -Raw -Encoding UTF8 scripts/dados-ficticios.mjs | docker compose exec -T api node --input-type=module
   ```

6. Abra <http://localhost:8080>.

Para desligar: `docker compose stop`. Para apagar também os dados: `docker compose down -v`.

## Como executar os testes

Requisitos adicionais: Node.js 24.

```bash
docker compose up -d db
cd backend
npm ci
set -a && . ../.env.example && set +a
npm run test:cobertura
```

Pipeline: <https://github.com/LucasECota/diario-mgm/actions>

## Como testar o sistema

### Dados fictícios (depois do passo 5)

| Perfil | Login | Senha |
|---|---|---|
| Gestão (coordenação) | `coordenacao` | `troque-esta-senha` |
| Professor | `prof.demo` | `professor123` |

Turma **6º Demonstração**, com 5 alunos, notas dos quatro bimestres e uma chamada. São senhas de demonstração. Em qualquer uso real, defina `GESTAO_LOGIN` e `GESTAO_SENHA` no arquivo `.env` **antes da primeira subida**: a conta inicial só é criada se o login ainda não existir, e o sistema não tem troca de senha.

### Histórias implementadas

- **H01 — Cadastros:** alunos, turmas (cada uma em uma sala livre no seu turno), disciplinas e salas (em **Cadastros**); professores e coordenadores (em **Equipe**, onde também se marcam as turmas de cada professor); matrícula por ano (em **Cadastros → Alunos**).
- **H02 — Chamada:** feita pelo professor, uma por dia em cada turma e disciplina (até 10 por turma no dia); correção pela gestão, com justificativa.
- **H04 — Notas:** quatro bimestres de 25 pontos, recuperação, período fechado e pedido de alteração à coordenação.
- **H05 — Boletim em PDF:** de um aluno ou da turma toda.
- **H07 — Histórico escolar em PDF:** todos os anos em que o aluno esteve matriculado.

**Excluir um cadastro feito por engano** (só a coordenação, sempre com confirmação): o botão **Excluir** apaga o registro apenas se ele ainda não tem histórico. Caso contrário o sistema recusa e sugere **Inativar** ou **Desativar**.

| Cadastro | Pode ser excluído quando | Sai junto |
|---|---|---|
| Aluno | não tem notas, presenças nem pedidos de liberação e tem no máximo uma matrícula | a matrícula |
| Professor | não tem chamadas, lançamentos nem pedidos de liberação | o login e as ligações com turmas |
| Turma | não tem alunos matriculados, chamadas, notas nem pedidos de liberação | as ligações com professores |
| Disciplina | nunca foi usada por professor, turma, chamada, nota ou pedido | — |
| Sala | nenhuma turma a usa | — |
| Coordenador | não é a própria conta nem a inicial (`GESTAO_LOGIN`) e não tem ações registradas | — |

Cada exclusão fica registrada na auditoria (quem excluiu e o quê), que continua sem poder ser alterada ou apagada.

As telas mostram só as turmas do ano letivo atual (o mais recente entre as turmas cadastradas); a página **Períodos** é a exceção e usa o ano do calendário. Os anos anteriores aparecem no histórico escolar de cada aluno, gerado em **Notas → Boletim e histórico** ou pelo botão **Histórico** em **Cadastros → Alunos**.

### Roteiro sugerido

1. **H01:** entre como `coordenacao`. Em **Cadastros**, cadastre um aluno na turma de demonstração e busque pelo nome. Em **Equipe**, veja os professores e a coordenação (**Adicionar professor(a)** ou **Adicionar coordenador(a)** cria o cadastro e o login; em **Editar**, marque as turmas em que o professor leciona).
2. **H02:** saia e entre como `prof.demo`. Em **Chamada**, escolha a turma e uma **data anterior** a hoje (a de hoje já vem nos dados de demonstração), marque uma falta e salve. Clique na chamada salva para ver presentes e faltosos.
3. **H04:** em **Notas**, altere a nota de um aluno. Lance, por exemplo, nota 10 e recuperação 20: o bimestre fica com 15. Veja também **Ano todo**.
4. **Período fechado:** como `coordenacao`, feche o 1º bimestre em **Períodos**. Como `prof.demo`, em **Notas**, escolha um aluno e a nova nota, marque **Pedir liberação (período fechado)**, escreva a justificativa e clique em **Enviar pedido** (sem justificativa não dá para enviar). Faça um segundo pedido, para outro aluno. Como `coordenacao`, em **Períodos**, clique em um pedido para ver o resumo e use **Aceitar** (a nota muda na hora); no outro, use **Recusar** e escreva o motivo. Como `prof.demo`, veja os avisos com a resposta e dispense-os em **Entendi**. A coordenação continua podendo alterar direto uma nota de período fechado, com justificativa.
5. **H05:** como `coordenacao`, em **Notas → Boletim e histórico**, escolha a turma e um aluno (ou a turma toda) e clique em **Gerar boletim**.
6. **H07:** na mesma tela, escolha um aluno e clique em **Gerar histórico escolar**. Os dados de demonstração têm só o ano atual; com matrículas em outros anos, o histórico traz uma coluna por ano.

## Limitações conhecidas

- Não implementados: alerta de frequência (H03), alocação de salas e horários (H06), importação de planilhas e acesso de responsáveis.
- Cada turma pode ter uma sala fixa por ano letivo e turno, mas não há grade de horários nem troca de sala por aula. A capacidade da sala não é comparada com o número de alunos, e inativar uma sala não a retira das turmas que já a usam.
- A senha mínima é de 6 caracteres. Não há troca nem redefinição de senha, nem para a coordenação, e não há bloqueio após tentativas de login erradas.
- Não há transferência de turma no mesmo ano letivo: cada aluno tem uma única matrícula por ano.
- O histórico escolar de um aluno inativo sai sem as notas (só frequência e resultado). Para emiti-lo completo, reative o aluno antes.
- Se uma disciplina fica sem professor na turma (turma desmarcada em **Equipe**), as notas dela deixam de aparecer nas telas, no boletim e no histórico até que um professor seja vinculado de novo. As notas continuam gravadas.
- A página **Períodos** só controla os bimestres do ano do calendário, mesmo que o ano letivo das turmas seja outro.
- A auditoria não tem tela: a consulta é feita pela API (`GET /historico/auditoria`).
- Os testes automatizados cobrem as regras de domínio e a API; as telas (front-end) não têm testes automatizados.
- A lista de pedidos de liberação consulta tabelas de outros módulos, em desacordo com a regra de dependência da arquitetura.
- Não há HTTPS nem rotina de backup: o sistema é para uso local.

## Contato

Lucas Emanuel Cota Carneiro — <https://github.com/LucasECota>
