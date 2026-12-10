import request from 'supertest';
import { NotaRepositorio } from '../../src/modulos/avaliacao/repositorio/notaRepositorio';
import { AvaliacaoServico } from '../../src/modulos/avaliacao/servicos/avaliacaoServico';
import { CadastroRepositorio } from '../../src/modulos/cadastro/repositorio/cadastroRepositorio';
import { CadastroServico } from '../../src/modulos/cadastro/servicos/cadastroServico';
import type { DocumentoPdf } from '../../src/modulos/documentos/dominio/geradorPdf';
import { BoletimServico } from '../../src/modulos/documentos/servicos/boletimServico';
import { FrequenciaRepositorio } from '../../src/modulos/frequencia/repositorio/frequenciaRepositorio';
import { FrequenciaServico } from '../../src/modulos/frequencia/servicos/frequenciaServico';
import { HistoricoRepositorio } from '../../src/modulos/historico-auditoria/repositorio/historicoRepositorio';
import { HistoricoServico } from '../../src/modulos/historico-auditoria/servicos/historicoServico';
import { ANO, criarCenario, fazerChamadas, lancarNotas, type Cenario, type Turma } from './cenario';

describe('boletim e histórico em PDF', () => {
  let c: Cenario;
  let t: Turma;
  let segunda: number;
  let faltoso: number; // passou nas notas, faltou demais
  let semNota: number; // reprovado por nota em uma disciplina

  beforeAll(async () => {
    c = await criarCenario();
    t = await c.turmaCompleta('doc');
    [faltoso, semNota] = t.alunos;
    segunda = await c.criar('/disciplinas', { nome: 'Segunda disciplina' });
    await c.criar('/vinculos', { turmaId: t.turmaId, disciplinaId: segunda, professorId: t.professorId });
    const outra = { turmaId: t.turmaId, disciplinaId: segunda };
    await lancarNotas(c, t, faltoso, [20, 21.5, 23, 24.5]); // 89
    await lancarNotas(c, outra, faltoso, [15, 15, 15.5, 14.5]); // 60
    await lancarNotas(c, t, semNota, [15, 15, 15, 15]); // 60
    await lancarNotas(c, outra, semNota, [13, 13, 11.5, 16]); // 53,5 -> 54
    await fazerChamadas(t, [[true, false], [true, true]]); // 50% e 100%
  });
  afterAll(() => c.fechar());

  const pdf = (caminho: string) => c.gestao.get(caminho).buffer(true).parse((res, fim) => {
    const partes: Buffer[] = [];
    res.on('data', (p: Buffer) => partes.push(p));
    res.on('end', () => fim(null, Buffer.concat(partes)));
  });
  const paginas = (corpo: Buffer) => corpo.toString('latin1').match(/\/Type\s*\/Page(?!s)/g)?.length;

  it.each([
    ['boletim de um aluno', () => `/documentos/boletim?turmaId=${t.turmaId}&alunoId=${faltoso}`, 1],
    ['boletim da turma toda', () => `/documentos/boletim?turmaId=${t.turmaId}`, 2],
    ['histórico escolar', () => `/documentos/historico?alunoId=${faltoso}`, 1],
  ])('devolve o PDF: %s', async (_caso, caminho, quantas) => {
    const r = await pdf(caminho());
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toMatch('application/pdf');
    expect(r.body.subarray(0, 5).toString()).toBe('%PDF-');
    expect(paginas(r.body)).toBe(quantas);
  });

  /** Mesmos serviços da aplicação, mas guardando o documento em vez de desenhar o PDF. */
  const conteudo = async (gerar: (s: BoletimServico) => Promise<Buffer>) => {
    let documento!: DocumentoPdf;
    const cadastro = new CadastroServico(new CadastroRepositorio(c.app), c.acesso);
    const historico = new HistoricoServico(new HistoricoRepositorio(c.app), cadastro);
    const frequencia = new FrequenciaServico(new FrequenciaRepositorio(c.app), cadastro, historico);
    const avaliacao = new AvaliacaoServico(new NotaRepositorio(c.app), cadastro, frequencia, historico);
    await gerar(new BoletimServico(cadastro, avaliacao, frequencia, {
      gerar: async (d) => { documento = d; return Buffer.from(''); },
    }));
    return documento.paginas[0];
  };
  const gestao = { id: 1, login: 'coord.ficticia', nome: 'Coordenação', papel: 'gestao' as const };
  const textos = (tabela: { texto: string; detalhe?: string }[][]) =>
    tabela.slice(1).map((l) => l.map((x) => (x.detalhe ? `${x.texto} ${x.detalhe}` : x.texto)));

  it('boletim: aprovado em cada disciplina e reprovado por frequência no resultado final', async () => {
    const pagina = await conteudo((s) => s.gerarBoletim(gestao, t.turmaId, faltoso));
    expect(textos(pagina.tabela)).toEqual([
      ['Disciplina doc', '20', '21,5', '23', '24,5', '89', 'Aprovado'],
      ['Segunda disciplina', '15', '15', '15,5', '14,5', '60', 'Aprovado'],
    ]);
    expect(pagina.destaque).toEqual({ texto: 'Resultado final: Reprovado por frequência', alerta: true });
  });

  it('boletim: disciplina abaixo de 60 aparece reprovada, e o resultado final também', async () => {
    const pagina = await conteudo((s) => s.gerarBoletim(gestao, t.turmaId, semNota));
    expect(textos(pagina.tabela).map((l) => [l[5], l[6]])).toEqual([['60', 'Aprovado'], ['54', 'Reprovado']]);
    expect(pagina.destaque).toEqual({ texto: 'Resultado final: Reprovado', alerta: true });
  });

  it.each([
    ['reprovado por frequência', () => faltoso, ['89 Aprovado'], ['60 Aprovado'], '50%', 'Reprovado por frequência'],
    ['reprovado por nota', () => semNota, ['60 Aprovado'], ['54 Reprovado'], '100%', 'Reprovado'],
  ])('histórico de aluno %s', async (_caso, aluno, primeira, outra, frequencia, resultado) => {
    const pagina = await conteudo((s) => s.gerarHistorico(gestao, aluno()));
    expect(textos(pagina.tabela)).toEqual([
      ['Disciplina doc', ...primeira],
      ['Segunda disciplina', ...outra],
      ['Frequência', frequencia],
      ['Resultado', resultado],
    ]);
  });

  it('ano sem nenhuma disciplina fica em andamento, não aprovado', async () => {
    const turmaId = await c.criar('/turmas', { nome: 'Sem disciplina', ano: ANO + 1, turno: 'manha' });
    const alunoId = await c.criar('/alunos', { nome: 'Aluno Novato', turmaId });
    const pagina = await conteudo((s) => s.gerarHistorico(gestao, alunoId));
    expect(textos(pagina.tabela).at(-1)).toEqual(['Resultado', 'Em andamento']);
  });

  it('explica quando não há o que gerar', async () => {
    const vazia = await c.criar('/turmas', { nome: 'Vazia', ano: ANO, turno: 'tarde' });
    const semMatricula = await c.criar('/alunos', { nome: 'Sem Matricula' });
    expect((await c.gestao.get(`/documentos/boletim?turmaId=${vazia}`)).status).toBe(400);
    expect((await c.gestao.get(`/documentos/boletim?turmaId=${t.turmaId}&alunoId=${semMatricula}`)).status).toBe(404);
    expect((await c.gestao.get(`/documentos/historico?alunoId=${semMatricula}`)).status).toBe(404);
    expect((await c.gestao.get('/documentos/historico?alunoId=999999')).status).toBe(404);
  });

  it('exige login', async () => {
    expect((await request(c.servidor).get(`/documentos/boletim?turmaId=${t.turmaId}`)).status).toBe(401);
  });
});
