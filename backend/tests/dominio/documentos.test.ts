import { montarBoletim, montarHistorico, type AlunoNoBoletim, type AnoNoHistorico } from '../../src/modulos/documentos/dominio/boletim';
import { BRASAO } from '../../src/modulos/documentos/servicos/brasao';
import { GeradorPdfMake } from '../../src/modulos/documentos/servicos/geradorPdfMake';

const emissao = { brasao: BRASAO, data: '10/12/2025' };
const identificacao = { nome: 'Aluno Ficticio', matricula: '202500001', nascimento: '2014-03-09', responsavel: null };
const frequencia = { diasRegistrados: 8, faltas: 4, percentual: 50, abaixo: true };
const bimestre = (nota: number) => ({ nota, abaixo: nota < 15 });

const aprovada = {
  disciplina: 'Artes', bimestres: [20, 21.5, 23, 24.5].map(bimestre), total: 89, parcial: false, abaixo: false, situacao: 'aprovado' as const,
};
const reprovada = {
  disciplina: 'Ciências', bimestres: [13, 13, 11.5, 16].map(bimestre), total: 54, parcial: false, abaixo: true, situacao: 'reprovado' as const,
};
const aberta = {
  disciplina: 'História', bimestres: [bimestre(20), null, null, null], total: 20, parcial: true, abaixo: false, situacao: 'em andamento' as const,
};

const boletim = (aluno: Partial<AlunoNoBoletim> = {}) => montarBoletim('6º B', 2025, 'Tarde', [
  { ...identificacao, frequencia, disciplinas: [aprovada, reprovada, aberta], resultado: 'reprovado', ...aluno },
], emissao).paginas[0];

describe('boletim', () => {
  it('cada componente diz se foi aprovado, reprovado ou está em andamento', () => {
    const [, ...linhas] = boletim().tabela;
    expect(linhas.map((l) => [l[0].texto, l[5].texto, l[6].texto, l[6].alerta])).toEqual([
      ['Artes', '89', 'Aprovado', false],
      ['Ciências', '54', 'Reprovado', true],
      ['História', '20*', 'Em andamento', false],
    ]);
  });

  it.each([
    ['aprovado', 'Resultado final: Aprovado', false],
    ['reprovado', 'Resultado final: Reprovado', true],
    ['reprovado por frequência', 'Resultado final: Reprovado por frequência', true],
    ['em andamento', 'Resultado final: Em andamento', false],
  ] as const)('destaca o resultado final: %s', (resultado, texto, alerta) => {
    expect(boletim({ resultado }).destaque).toEqual({ texto, alerta });
  });

  it('reprovação por frequência não muda a situação dos componentes aprovados pela nota', () => {
    const pagina = boletim({ disciplinas: [aprovada], resultado: 'reprovado por frequência' });
    expect(pagina.tabela[1][6]).toEqual({ texto: 'Aprovado', alerta: false });
    expect(pagina.destaque?.texto).toMatch(/Reprovado por frequência/);
  });

  it('mostra os dados do aluno e o que não foi informado', () => {
    expect(boletim().campos).toEqual(expect.arrayContaining([
      ['Data de nascimento', '09/03/2014'], ['Responsável', 'Não informado'], ['Turma', '6º B'],
    ]));
  });

  it('gera uma página por aluno', () => {
    const aluno: AlunoNoBoletim = { ...identificacao, frequencia, disciplinas: [aprovada], resultado: 'aprovado' };
    expect(montarBoletim('6º B', 2025, 'Tarde', [aluno, aluno], emissao).paginas).toHaveLength(2);
  });
});

describe('histórico escolar', () => {
  const ano = (n: number, resultado: AnoNoHistorico['resultado'], disciplinas: AnoNoHistorico['disciplinas']): AnoNoHistorico =>
    ({ ano: n, turma: '6º B', frequencia, disciplinas, resultado });
  const linha = (tabela: { texto: string }[][], nome: string) => tabela.find((l) => l[0].texto === nome)!.slice(1);

  it('cada nota traz a situação escrita, e a reprovada vem destacada', () => {
    const { tabela } = montarHistorico(identificacao, [
      ano(2024, 'aprovado', [aprovada, { ...reprovada, total: 60, abaixo: false, situacao: 'aprovado' }]),
      ano(2025, 'reprovado', [aberta, reprovada]),
    ], emissao).paginas[0];

    expect(linha(tabela, 'Artes')).toEqual([{ texto: '89', detalhe: 'Aprovado', alerta: false }, { texto: '-', alerta: false }]);
    expect(linha(tabela, 'Ciências')).toEqual([
      { texto: '60', detalhe: 'Aprovado', alerta: false }, { texto: '54', detalhe: 'Reprovado', alerta: true },
    ]);
    expect(linha(tabela, 'História')[1]).toMatchObject({ texto: '20*', detalhe: 'Em andamento' });
  });

  it('a linha Resultado mostra o desfecho de cada ano', () => {
    const { tabela } = montarHistorico(identificacao, [
      ano(2022, 'aprovado', [aprovada]),
      ano(2023, 'reprovado', [reprovada]),
      ano(2024, 'reprovado por frequência', [aprovada]),
      ano(2025, 'em andamento', [aberta]),
    ], emissao).paginas[0];

    expect(linha(tabela, 'Resultado')).toEqual([
      { texto: 'Aprovado', alerta: false },
      { texto: 'Reprovado', alerta: true },
      { texto: 'Reprovado por frequência', alerta: true },
      { texto: 'Em andamento', alerta: false },
    ]);
  });

  it('disciplina sem nota aparece com traço', () => {
    const semNota = { ...aberta, total: null, parcial: true };
    const { tabela } = montarHistorico(identificacao, [ano(2025, 'em andamento', [semNota])], emissao).paginas[0];
    expect(linha(tabela, 'História')).toEqual([{ texto: '-', alerta: false }]);
  });

  it('cinco anos com doze componentes cabem em uma página A4', async () => {
    const componentes = Array.from({ length: 12 }, (_, i) => ({ ...reprovada, disciplina: `Componente curricular ${i + 1}` }));
    const documento = montarHistorico(
      identificacao,
      [2021, 2022, 2023, 2024, 2025].map((n) => ano(n, 'reprovado por frequência', componentes)),
      emissao,
    );
    const pdf = (await new GeradorPdfMake().gerar(documento)).toString('latin1');
    expect(pdf.startsWith('%PDF-')).toBe(true);
    expect(pdf.match(/\/Type\s*\/Page(?!s)/g)).toHaveLength(1);
  });
});
