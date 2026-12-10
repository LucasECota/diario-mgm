// Peças para organizar listas longas: ordenação pelo cabeçalho e separação em categorias.
import { useState } from 'react';

export type Valor = string | number | null | undefined;

const comparar = (a: string | number, b: string | number) =>
  typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'pt-BR', { numeric: true });

/**
 * Ordena pela coluna clicada; um segundo clique inverte. Valores vazios ficam sempre no fim.
 * `colunas` diz qual valor de cada item é comparado em cada coluna.
 */
export function useOrdenacao<T>(colunas: Record<string, (item: T) => Valor>, inicial: string) {
  const [ordem, setOrdem] = useState({ coluna: inicial, crescente: true });
  // Se a coluna escolhida não existe nesta tabela, vale a inicial.
  const coluna = ordem.coluna in colunas ? ordem.coluna : inicial;

  const ordenar = (itens: T[]) => [...itens].sort((x, y) => {
    const a = colunas[coluna](x);
    const b = colunas[coluna](y);
    const vazioA = a === null || a === undefined || a === '';
    const vazioB = b === null || b === undefined || b === '';
    if (vazioA || vazioB) return Number(vazioA) - Number(vazioB);
    return ordem.crescente ? comparar(a, b) : comparar(b, a);
  });

  const cabecalho = (chave: string, rotulo: string) => {
    const ativa = chave === coluna;
    return (
      <th key={chave} aria-sort={ativa ? (ordem.crescente ? 'ascending' : 'descending') : undefined}>
        <button
          type="button" className="ordenar" title={`Ordenar por ${rotulo.toLowerCase()}`}
          onClick={() => setOrdem({ coluna: chave, crescente: ativa ? !ordem.crescente : true })}
        >
          {rotulo}
          <span aria-hidden="true" className={ativa ? undefined : 'inativa'}>{ativa && !ordem.crescente ? '▼' : '▲'}</span>
        </button>
      </th>
    );
  };

  return { ordenar, cabecalho };
}

export interface Categoria { valor: string; rotulo: string; total: number }

/** Botões que separam a lista em categorias, cada um com a quantidade de itens. */
export function Categorias({ rotulo, opcoes, atual, aoEscolher }: {
  rotulo: string; opcoes: Categoria[]; atual: string | null; aoEscolher: (valor: string) => void;
}) {
  return (
    <div className="categorias">
      <span aria-hidden="true">{rotulo}</span>
      <div className="sub" role="group" aria-label={rotulo}>
        {opcoes.map((o) => (
          <button key={o.valor} type="button" aria-pressed={o.valor === atual} onClick={() => aoEscolher(o.valor)}>
            {o.rotulo} <span className="total">{o.total}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export const situacaoDe = (r: { ativo: boolean }) => (r.ativo ? 'ativo' : 'inativo');
export const ATIVOS: [string, string][] = [['ativo', 'Ativos'], ['inativo', 'Inativos']];

/** Lista suspensa para filtrar por situação; o valor vazio mostra todas. */
export function FiltroSituacao({ valor, opcoes, aoEscolher }: {
  valor: string; opcoes: [string, string][]; aoEscolher: (valor: string) => void;
}) {
  return (
    <label className="situacao">
      Situação
      <select value={valor} onChange={(e) => aoEscolher(e.target.value)}>
        <option value="">Todas</option>
        {opcoes.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
      </select>
    </label>
  );
}

/** O ano letivo atual é o mais recente entre as turmas (0 se não há turma). */
export const anoLetivoAtual = (turmas: object[]) => Math.max(0, ...turmas.map((t) => Number((t as { ano: unknown }).ano)));

export interface TurmaDaLista { id: number; nome: string; ano: number }

/** As turmas presentes nos vínculos, sem repetição. */
export const turmasDe = (vinculos: { turmaId: number; turma: string; ano: number }[]): TurmaDaLista[] =>
  [...new Map(vinculos.map((v) => [v.turmaId, { id: v.turmaId, nome: v.turma, ano: v.ano }])).values()];

/** Opções de turma separadas por ano letivo, do mais recente para o mais antigo. */
export function OpcoesDeTurma({ turmas }: { turmas: TurmaDaLista[] }) {
  const anos = [...new Set(turmas.map((t) => t.ano))].sort((a, b) => b - a);
  return (
    <>
      {anos.map((ano) => (
        <optgroup key={ano} label={`Ano letivo ${ano}`}>
          {turmas.filter((t) => t.ano === ano).sort((a, b) => comparar(a.nome, b.nome))
            // O ano se repete na opção para continuar visível com a lista fechada.
            .map((t) => <option key={t.id} value={t.id}>{t.nome} ({t.ano})</option>)}
        </optgroup>
      ))}
    </>
  );
}
