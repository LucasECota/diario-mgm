import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type Usuario } from '../api';
import { Frequencia, Nota, Selo, useAcao, type ResumoFrequencia, useVinculos, valores } from '../comum';
import { useFiltro } from '../filtro';
import { Icone } from '../icones';
import { FiltroSituacao, useOrdenacao } from '../listas';
import { AnoTodo } from './AnoTodo';
import { Boletim } from './Boletim';

interface Bimestre { bimestre: number; nota: number; recuperacao: number | null; valida: number }
interface Linha {
  alunoId: number; nome: string; bimestres: Bimestre[]; notaFinal: number | null; situacao: string;
  frequencia: ResumoFrequencia;
}

const numero = (v: string) => (v === '' ? null : Number(v.replace(',', '.')));
const SITUACOES: [string, string][] = [['aprovado', 'Aprovados'], ['reprovado', 'Reprovados'], ['em andamento', 'Em andamento']];
const doBimestre = (n: number) => (l: Linha) => l.bimestres.find((b) => b.bimestre === n)?.valida;

export function Notas({ usuario }: { usuario: Usuario }) {
  const [visao, setVisao] = useState<'disciplina' | 'ano' | 'boletim'>('disciplina');
  return (
    <>
      <div className="sub" role="group" aria-label="Visão das notas">
        <button aria-pressed={visao === 'disciplina'} onClick={() => setVisao('disciplina')}>Por disciplina</button>
        <button aria-pressed={visao === 'ano'} onClick={() => setVisao('ano')}>Ano todo</button>
        {usuario.papel === 'gestao' && (
          <button aria-pressed={visao === 'boletim'} onClick={() => setVisao('boletim')}>Boletim e histórico</button>
        )}
      </div>
      {visao === 'disciplina' && <PorDisciplina usuario={usuario} />}
      {visao === 'ano' && <AnoTodo />}
      {visao === 'boletim' && <Boletim />}
    </>
  );
}

function PorDisciplina({ usuario }: { usuario: Usuario }) {
  const { atual, seletor } = useVinculos();
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const { executar, mensagem } = useAcao();
  const [situacao, setSituacao] = useState('');
  const filtro = useFiltro(linhas, (l) => l.nome, 'Buscar aluno', {
    restringir: (l) => !situacao || l.situacao === situacao,
    extra: <FiltroSituacao valor={situacao} opcoes={SITUACOES} aoEscolher={setSituacao} />,
  });
  const { ordenar, cabecalho } = useOrdenacao<Linha>({
    nome: (l) => l.nome, b1: doBimestre(1), b2: doBimestre(2), b3: doBimestre(3), b4: doBimestre(4),
    final: (l) => l.notaFinal, frequencia: (l) => l.frequencia.percentual, situacao: (l) => l.situacao,
  }, 'nome');

  // Só a carga mais recente vale: uma resposta atrasada de outra turma é descartada.
  const carga = useRef(0);
  const carregar = useCallback(async () => {
    const minha = ++carga.current;
    if (!atual) {
      setLinhas([]);
      return;
    }
    const quadro = await api<Linha[]>('GET', `/notas?turmaId=${atual.turmaId}&disciplinaId=${atual.disciplinaId}`);
    if (minha === carga.current) setLinhas(quadro);
  }, [atual?.id]);

  // Ao trocar de turma, não deixa na tela as notas da anterior.
  useEffect(() => setLinhas([]), [atual?.id]);

  useEffect(() => {
    void executar(carregar);
  }, [carregar, executar]);

  return (
    <>
      {seletor}
      {!atual && <p className="vazio">Escolha a turma e a disciplina para ver as notas.</p>}
      {atual && (
        <>
          <h3>Lançar ou alterar nota (0 a 25 por bimestre)</h3>
          <form onSubmit={async (evento) => {
            const d = valores(evento);
            const corpo = {
              turmaId: atual.turmaId, disciplinaId: atual.disciplinaId, alunoId: Number(d.alunoId),
              bimestre: Number(d.bimestre), nota: numero(d.nota), recuperacao: numero(d.recuperacao),
              justificativa: d.justificativa || undefined,
            };
            if (await executar(() => api('PUT', '/notas', corpo), 'Nota salva.')) await carregar();
          }}>
            <label>Aluno
              <select name="alunoId" required>
                <option value="">Escolha…</option>
                {linhas.map((l) => <option key={l.alunoId} value={l.alunoId}>{l.nome}</option>)}
              </select>
            </label>
            <label>Bimestre
              <select name="bimestre">{[1, 2, 3, 4].map((b) => <option key={b}>{b}</option>)}</select>
            </label>
            <label>Nota do bimestre<input name="nota" inputMode="decimal" required placeholder="De 0 a 25. Ex.: 14,5" autoComplete="off" pattern="\d{1,2}([.,]\d{1,2})?" title="De 0 a 25, com até 2 casas decimais" /></label>
            <label>Nota da prova de recuperação<input name="recuperacao" inputMode="decimal" placeholder="Deixe vazio se não fez" autoComplete="off" pattern="\d{1,2}([.,]\d{1,2})?" title="De 0 a 25, com até 2 casas decimais" aria-describedby="sobre-recuperacao" />
              <span className="dica" id="sobre-recuperacao">Substitui a nota do bimestre abaixo de 15. O máximo que passa a valer é 15.</span>
            </label>
            <label>Justificativa (período fechado)<input name="justificativa" /></label>
            <button type="submit"><Icone nome="salvar" />Salvar nota</button>
          </form>
          {mensagem}

          {filtro.campo}
          {filtro.nadaEncontrado}
          <div className="tabela rolavel" tabIndex={0} role="region" aria-label="Quadro de notas"><table className="notas">
            <thead>
              <tr>
                {cabecalho('nome', 'Aluno')}
                {[1, 2, 3, 4].map((n) => cabecalho(`b${n}`, `${n}º`))}
                {cabecalho('final', 'Final')}{cabecalho('frequencia', 'Frequência')}{cabecalho('situacao', 'Situação')}
              </tr>
            </thead>
            <tbody>
              {ordenar(filtro.filtrados).map((l) => (
                <tr key={l.alunoId}>
                  <td>{l.nome}</td>
                  {[1, 2, 3, 4].map((n) => {
                    const b = l.bimestres.find((x) => x.bimestre === n);
                    return <td key={n}>{b ? <Nota valor={b.valida} minimo={15} /> : '—'}</td>;
                  })}
                  <td>{l.notaFinal === null ? '—' : <Nota valor={l.notaFinal} minimo={60} />}</td>
                  <td><Frequencia valor={l.frequencia} /></td>
                  <td><Selo texto={l.situacao} /></td>
                </tr>
              ))}
            </tbody>
          </table></div>

          {usuario.papel === 'professor' && (
            <>
              <h3>Pedir liberação de período fechado</h3>
              <form onSubmit={async (evento) => {
                const d = valores(evento);
                await executar(() => api('POST', '/historico/liberacoes', {
                  turmaId: atual.turmaId, disciplinaId: atual.disciplinaId,
                  bimestre: Number(d.bimestre), motivo: d.motivo,
                }), 'Pedido enviado à coordenação.');
              }}>
                <label>Bimestre
                  <select name="bimestre">{[1, 2, 3, 4].map((b) => <option key={b}>{b}</option>)}</select>
                </label>
                <label>Motivo<input name="motivo" required /></label>
                <button type="submit"><Icone nome="enviar" />Pedir liberação</button>
              </form>
            </>
          )}
        </>
      )}
      {!atual && mensagem}
    </>
  );
}
