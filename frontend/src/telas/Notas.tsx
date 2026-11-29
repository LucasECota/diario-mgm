import { useCallback, useEffect, useState } from 'react';
import { api, type Usuario } from '../api';
import { useAcao, useVinculos, valores } from '../comum';

interface Bimestre { bimestre: number; nota: number; recuperacao: number | null; valida: number }
interface Linha {
  alunoId: number; nome: string; bimestres: Bimestre[]; notaFinal: number | null; situacao: string;
  frequencia: { percentual: number | null; faltas: number };
}

const numero = (v: string) => (v === '' ? null : Number(v.replace(',', '.')));

export function Notas({ usuario }: { usuario: Usuario }) {
  const { atual, seletor } = useVinculos();
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const { executar, mensagem } = useAcao();

  const carregar = useCallback(async () => {
    if (!atual) {
      setLinhas([]);
      return;
    }
    setLinhas(await api('GET', `/notas?turmaId=${atual.turmaId}&disciplinaId=${atual.disciplinaId}`));
  }, [atual?.id]);

  useEffect(() => {
    void executar(carregar);
  }, [carregar, executar]);

  return (
    <>
      {seletor}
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
            <label>Nota<input name="nota" inputMode="decimal" required /></label>
            <label>Recuperação (se houver)<input name="recuperacao" inputMode="decimal" /></label>
            <label>Justificativa (período fechado)<input name="justificativa" /></label>
            <button type="submit">Salvar nota</button>
          </form>
          {mensagem}

          <table>
            <thead>
              <tr><th>Aluno</th><th>1º</th><th>2º</th><th>3º</th><th>4º</th><th>Final</th><th>Frequência</th><th>Situação</th></tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.alunoId}>
                  <td>{l.nome}</td>
                  {[1, 2, 3, 4].map((n) => {
                    const b = l.bimestres.find((x) => x.bimestre === n);
                    return <td key={n}>{b ? b.valida : '—'}{b?.recuperacao != null && ' (rec.)'}</td>;
                  })}
                  <td>{l.notaFinal ?? '—'}</td>
                  <td>{l.frequencia.percentual === null ? '—' : `${l.frequencia.percentual}% (${l.frequencia.faltas} faltas)`}</td>
                  <td>{l.situacao}</td>
                </tr>
              ))}
            </tbody>
          </table>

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
