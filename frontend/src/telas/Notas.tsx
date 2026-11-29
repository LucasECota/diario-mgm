import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type Usuario } from '../api';
import { Nota, Selo, useAcao, useVinculos, valores } from '../comum';
import { useFiltro } from '../filtro';
import { AnoTodo } from './AnoTodo';

interface Bimestre { bimestre: number; nota: number; recuperacao: number | null; valida: number }
interface Linha {
  alunoId: number; nome: string; bimestres: Bimestre[]; notaFinal: number | null; situacao: string;
  frequencia: { percentual: number | null; faltas: number };
}

const br = (n: number) => n.toLocaleString('pt-BR');

const numero = (v: string) => (v === '' ? null : Number(v.replace(',', '.')));

export function Notas({ usuario }: { usuario: Usuario }) {
  const [visao, setVisao] = useState<'disciplina' | 'ano'>('disciplina');
  return (
    <>
      <div className="sub" role="group" aria-label="Visão das notas">
        <button aria-pressed={visao === 'disciplina'} onClick={() => setVisao('disciplina')}>Por disciplina</button>
        <button aria-pressed={visao === 'ano'} onClick={() => setVisao('ano')}>Ano todo</button>
      </div>
      {visao === 'ano' ? <AnoTodo /> : <PorDisciplina usuario={usuario} />}
    </>
  );
}

function PorDisciplina({ usuario }: { usuario: Usuario }) {
  const { atual, seletor } = useVinculos();
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const { executar, mensagem } = useAcao();
  const filtro = useFiltro(linhas, (l) => l.nome, 'Buscar aluno');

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
            <label>Nota<input name="nota" inputMode="decimal" required pattern="\d{1,2}([.,]\d{1,2})?" title="De 0 a 25, com até 2 casas decimais" /><span className="dica">De 0 a 25. Ex.: 14,5</span></label>
            <label>Recuperação<input name="recuperacao" inputMode="decimal" pattern="\d{1,2}([.,]\d{1,2})?" title="De 0 a 25, com até 2 casas decimais" /><span className="dica">Só se a nota for menor que 15</span></label>
            <label>Justificativa (período fechado)<input name="justificativa" /></label>
            <button type="submit">Salvar nota</button>
          </form>
          {mensagem}

          <p className="dica">Notas em <span className="abaixo">vermelho</span> estão abaixo da média: 15 no bimestre e 60 no ano.</p>
          {filtro.campo}
          {filtro.nadaEncontrado}
          <div className="tabela rolavel" tabIndex={0} role="region" aria-label="Quadro de notas"><table className="notas">
            <thead>
              <tr><th>Aluno</th><th>1º</th><th>2º</th><th>3º</th><th>4º</th><th>Final</th><th>Frequência</th><th>Situação</th></tr>
            </thead>
            <tbody>
              {filtro.filtrados.map((l) => (
                <tr key={l.alunoId}>
                  <td>{l.nome}</td>
                  {[1, 2, 3, 4].map((n) => {
                    const b = l.bimestres.find((x) => x.bimestre === n);
                    return <td key={n}>{b ? <Nota valor={b.valida} minimo={15} /> : '—'}</td>;
                  })}
                  <td>{l.notaFinal === null ? '—' : <Nota valor={l.notaFinal} minimo={60} />}</td>
                  <td>{l.frequencia.percentual === null ? '—' : `${br(l.frequencia.percentual)}% (${l.frequencia.faltas} ${l.frequencia.faltas === 1 ? 'falta' : 'faltas'})`}</td>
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
                <button type="submit">Pedir liberação</button>
              </form>
            </>
          )}
        </>
      )}
      {!atual && mensagem}
    </>
  );
}
