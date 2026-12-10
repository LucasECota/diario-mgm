// Carrega dados fictícios para demonstração, usando a própria API. Roda dentro do contêiner da API:
//   docker compose exec -T api node --input-type=module < scripts/dados-ficticios.mjs
const API = 'http://localhost:3000';
const SENHA_PROFESSOR = 'professor123';
let token;

async function chamar(metodo, caminho, corpo) {
  const r = await fetch(API + caminho, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: corpo && JSON.stringify(corpo),
  });
  const texto = await r.text();
  const dados = texto ? JSON.parse(texto) : undefined;
  if (!r.ok) throw new Error(`${metodo} ${caminho}: ${dados?.erro ?? r.status}`);
  return dados;
}
const entrar = async (login, senha) => { token = undefined; token = (await chamar('POST', '/acesso/login', { login, senha })).token; };

const gestao = [process.env.GESTAO_LOGIN, process.env.GESTAO_SENHA];
await entrar(...gestao);
if ((await chamar('GET', '/turmas')).some((t) => t.nome === '6º Demonstração')) {
  console.log('Os dados de demonstração já foram carregados.');
  process.exit(0);
}

const ano = new Date().getFullYear();
const turma = await chamar('POST', '/turmas', { nome: '6º Demonstração', ano, turno: 'manha' });
const disciplina = await chamar('POST', '/disciplinas', { nome: 'Matemática (demonstração)' });
await chamar('POST', '/salas', { nome: 'Sala de demonstração', capacidade: 30 });
const professor = await chamar('POST', '/professores', { nome: 'Marta Vieira', login: 'prof.demo', senha: SENHA_PROFESSOR });
await chamar('POST', '/vinculos', { turmaId: turma.id, disciplinaId: disciplina.id, professorId: professor.id });

const alunos = [];
for (const nome of ['Ana Clara Ribeiro', 'Bernardo Lopes', 'Cecília Andrade', 'Davi Nogueira', 'Eduarda Pimentel']) {
  const aluno = await chamar('POST', '/alunos', { nome });
  await chamar('POST', '/matriculas', { alunoId: aluno.id, turmaId: turma.id });
  alunos.push(aluno);
}

await entrar('prof.demo', SENHA_PROFESSOR);
const chaves = { turmaId: turma.id, disciplinaId: disciplina.id };
const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
await chamar('POST', '/chamadas', {
  ...chaves, data: hoje, aula: 1,
  presencas: alunos.map((a, i) => ({ alunoId: a.id, presente: i !== 3 })),
});
const notas = [[20, 21, 19, 22], [18, 17.5, 16, 20], [15, 22, 23, 21], [10, 12, 11, 13], [24, 25, 23, 24]];
for (const [i, aluno] of alunos.entries()) {
  for (const [b, nota] of notas[i].entries()) {
    await chamar('PUT', '/notas', { ...chaves, alunoId: aluno.id, bimestre: b + 1, nota });
  }
}
console.log(`Pronto: turma "6º Demonstração" com 5 alunos. Professor: prof.demo / ${SENHA_PROFESSOR}`);
