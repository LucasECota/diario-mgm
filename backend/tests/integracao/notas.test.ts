import { criarCenario, fazerChamadas, lancarNotas, type Cenario, type Turma } from './cenario';

interface Linha {
  alunoId: number; notaFinal: number | null; total: number | null; situacao: string; situacaoDaNota: string;
  bimestres: { bimestre: number; nota: number; recuperacao: number | null; valida: number }[];
}

describe('notas e trilha de auditoria', () => {
  let c: Cenario;
  let t: Turma;
  let n = 0;

  beforeAll(async () => { c = await criarCenario(); });
  afterAll(() => c.fechar());
  beforeEach(async () => { t = await c.turmaCompleta(`nt${++n}`); });

  const corpo = (mudancas: object) => ({ turmaId: t.turmaId, disciplinaId: t.disciplinaId, alunoId: t.alunos[0], bimestre: 1, nota: 10, ...mudancas });
  const quadro = async (): Promise<Linha[]> =>
    (await t.professor.get(`/notas?turmaId=${t.turmaId}&disciplinaId=${t.disciplinaId}`)).body;
  const idDaNota = async () => String((await c.dono('notas').where({ aluno_id: t.alunos[0] }).first()).id);
  const auditoria = async () => (await c.gestao.get(`/historico/auditoria?tabela=notas&registro=${await idDaNota()}`)).body;

  it('o professor lança a nota e o quadro mostra a nota que vale após a recuperação', async () => {
    expect((await t.professor.put('/notas').send(corpo({ nota: 10, recuperacao: 20 }))).status).toBe(204);
    const [linha] = await quadro();
    expect(linha.bimestres).toEqual([expect.objectContaining({ nota: 10, recuperacao: 20, valida: 15 })]);
    expect(linha).toMatchObject({ notaFinal: null, total: 15, situacao: 'em andamento', situacaoDaNota: 'em andamento' });
  });

  it('cada alteração guarda o valor anterior, o novo, o autor e a justificativa', async () => {
    await t.professor.put('/notas').send(corpo({ nota: 10 }));
    await c.gestao.put('/notas').send(corpo({ nota: 18.5, justificativa: 'Erro de digitação' }));
    expect(await auditoria()).toEqual([
      expect.objectContaining({ campo: 'nota', valorAnterior: null, valorNovo: '10', autor: `prof.nt${n}`, justificativa: null }),
      expect.objectContaining({ campo: 'nota', valorAnterior: '10', valorNovo: '18.5', autor: 'coord.ficticia', justificativa: 'Erro de digitação' }),
    ]);
  });

  it('salvar o mesmo valor não cria linha na auditoria', async () => {
    await t.professor.put('/notas').send(corpo({ nota: 12 }));
    await t.professor.put('/notas').send(corpo({ nota: 12 }));
    expect(await auditoria()).toHaveLength(1);
    expect(await c.dono('notas').where({ aluno_id: t.alunos[0] })).toHaveLength(1);
  });

  it.each([
    ['nota acima de 25', { nota: 25.5 }],
    ['nota negativa', { nota: -1 }],
    ['três casas decimais', { nota: 10.123 }],
    ['nota como texto', { nota: '20' }],
    ['sem nota', { nota: undefined }],
    ['bimestre 0', { bimestre: 0 }],
    ['bimestre 5', { bimestre: 5 }],
    ['recuperação para quem tirou 15', { nota: 15, recuperacao: 20 }],
    ['aluno que não é da turma', { alunoId: 999999 }],
  ])('recusa %s sem gravar nada', async (_caso, mudancas) => {
    expect((await t.professor.put('/notas').send(corpo(mudancas))).status).toBe(400);
    expect(await c.dono('notas').where({ turma_id: t.turmaId })).toEqual([]);
  });

  it.each([0, 25])('aceita a nota %p', async (nota) => {
    expect((await t.professor.put('/notas').send(corpo({ nota }))).status).toBe(204);
  });

  it.each([
    [[15, 15, 15, 14.49], 59, 'reprovado'],
    [[15, 15, 15, 14.5], 60, 'aprovado'],
  ])('bimestres %j fecham o ano com %p: %s', async (notas, final, esperada) => {
    await lancarNotas(c, t, t.alunos[0], notas);
    await fazerChamadas(t, [[true], [true]]);
    expect((await quadro())[0]).toMatchObject({ notaFinal: final, situacao: esperada, situacaoDaNota: esperada });
  });

  describe('visão do ano todo', () => {
    const ano = async (agente = c.gestao) => (await agente.get(`/notas/ano?turmaId=${t.turmaId}`)).body;
    let segunda: number;

    beforeEach(async () => {
      segunda = await c.criar('/disciplinas', { nome: `Segunda ${n}` });
      await c.criar('/vinculos', { turmaId: t.turmaId, disciplinaId: segunda, professorId: t.professorId });
    });
    const nas = (disciplinaId: number) => ({ turmaId: t.turmaId, disciplinaId });

    it('caso da Tainá: aprovada em cada disciplina pela nota, reprovada só no resultado por frequência', async () => {
      const [taina, colega] = t.alunos;
      for (const aluno of t.alunos) {
        await lancarNotas(c, t, aluno, [20, 21.5, 23, 24.5]); // 89
        await lancarNotas(c, nas(segunda), aluno, [15, 15, 15.5, 14.5]); // 60
      }
      await fazerChamadas(t, [[true, false, true, false], [true, true, true, false]]); // 50% e 75%

      const linhas = await ano();
      const de = (id: number) => linhas.find((l: { alunoId: number }) => l.alunoId === id);
      expect(de(taina).frequencia.percentual).toBe(50);
      expect(de(taina).situacaoNoAno).toBe('reprovado por frequência');
      expect(de(taina).porDisciplina[t.disciplinaId]).toMatchObject({ notaFinal: 89, situacaoDaNota: 'aprovado', situacao: 'reprovado por frequência' });
      expect(de(taina).porDisciplina[segunda]).toMatchObject({ notaFinal: 60, situacaoDaNota: 'aprovado' });
      expect(de(colega)).toMatchObject({ situacaoNoAno: 'aprovado', frequencia: expect.objectContaining({ percentual: 75 }) });
    });

    it('uma disciplina abaixo de 60 reprova o ano; disciplina incompleta o deixa em andamento', async () => {
      const [reprovado, pendente] = t.alunos;
      await lancarNotas(c, t, reprovado, [20, 20, 20, 20]);
      await lancarNotas(c, nas(segunda), reprovado, [10, 10, 10, 10]);
      await lancarNotas(c, t, pendente, [20, 20, 20, 20]);
      await fazerChamadas(t, [[true], [true]]);

      const linhas = await ano();
      expect(linhas.map((l: { situacaoNoAno: string }) => l.situacaoNoAno)).toEqual(['reprovado', 'em andamento']);
      expect(linhas[0].porDisciplina[t.disciplinaId].situacaoDaNota).toBe('aprovado');
      expect(linhas[0].porDisciplina[segunda].situacaoDaNota).toBe('reprovado');
    });

    it('o professor vê só as disciplinas dele; a coordenação, todas', async () => {
      const outro = await c.criar('/professores', { nome: 'Outro', login: `outro.${n}`, senha: 'senha-ficticia' });
      const terceira = await c.criar('/disciplinas', { nome: `Terceira ${n}` });
      await c.criar('/vinculos', { turmaId: t.turmaId, disciplinaId: terceira, professorId: outro });
      expect(Object.keys((await ano(t.professor))[0].porDisciplina)).toHaveLength(2);
      expect(Object.keys((await ano())[0].porDisciplina)).toHaveLength(3);
    });
  });

  it('turma sem professor vinculado aparece vazia no ano todo', async () => {
    const turmaId = await c.criar('/turmas', { nome: `Vazia ${n}`, ano: 2025, turno: 'tarde' });
    expect((await c.gestao.get(`/notas/ano?turmaId=${turmaId}`)).body).toEqual([]);
  });
});
