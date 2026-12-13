# DiárioMGM v1.0

Diário escolar da Escola Municipal Murillo Garcia Moreira (Rio Piracicaba, MG), feito na disciplina CSI410 – Engenharia de Software II (UFOP). Os dados de demonstração são fictícios.

## Histórias entregues

- **H01 — Cadastros:** alunos, turmas, disciplinas, salas, professores, coordenadores e matrículas.
- **H02 — Chamada:** feita pelo professor, uma por dia em cada turma e disciplina; correção pela coordenação, com justificativa.
- **H04 — Notas:** quatro bimestres de 25 pontos, recuperação, fechamento de período e pedido de alteração à coordenação.
- **H05 — Boletim em PDF:** de um aluno ou da turma toda.
- **H07 — Histórico escolar em PDF:** todos os anos em que o aluno esteve matriculado.

## Principais funcionalidades

- Login com dois perfis, coordenação e professor, cada um com o seu menu.
- Quadro de notas por disciplina e do ano todo, com frequência e situação.
- Exclusão de cadastros feitos por engano, recusada quando já existe histórico.
- Auditoria somente de inserção para notas, presenças, períodos, pedidos e exclusões.

## Mudança

M01 — perfil de gestão diferente do de professor: pedida pela cliente antes do código do incremento 1 e já presente na tag `incremento-1`; não houve previsão de impacto anterior ao código.

## Problemas conhecidos

- O histórico escolar de um aluno inativo sai sem as notas. Reative o aluno antes de emiti-lo.
- Uma disciplina sem professor na turma some do boletim e do histórico (as notas continuam gravadas).
- Não há troca nem redefinição de senha.
- A página **Períodos** usa o ano do calendário; as demais usam o ano letivo mais recente das turmas.
- Não há limite de tentativas de login.
- O front-end não tem testes automatizados.
- Não implementados: alerta de frequência (H03) e alocação de salas e horários (H06).

A lista completa está no [README](https://github.com/LucasECota/diario-mgm#limitações-conhecidas).

## Como executar

Baixe o arquivo `diario-mgm-v1.0.zip` abaixo, extraia e, na pasta extraída, rode `docker compose up -d --build`. A interface fica em <http://localhost:8080>. O `LEIAME.md`, dentro do pacote, traz o passo a passo, os dados de demonstração e o roteiro de teste.

## Uso de IA

Código, testes (inclusive a escolha dos casos), documentação e estas notas feitos com o Claude Code.
