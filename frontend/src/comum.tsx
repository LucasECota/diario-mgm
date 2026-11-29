import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, type Vinculo } from './api';

/** Executa uma ação e guarda a mensagem de erro ou de sucesso. */
export function useAcao() {
  const [aviso, setAviso] = useState<{ erro: boolean; texto: string } | null>(null);
  const executar = useCallback(async (acao: () => Promise<unknown>, sucesso?: string) => {
    setAviso(null);
    try {
      await acao();
      if (sucesso) setAviso({ erro: false, texto: sucesso });
      return true;
    } catch (e) {
      setAviso({ erro: true, texto: (e as Error).message });
      return false;
    }
  }, []);
  const mensagem = aviso && (
    <p role={aviso.erro ? 'alert' : 'status'} className={`mensagem ${aviso.erro ? 'erro' : 'sucesso'}`}>{aviso.texto}</p>
  );
  return { executar, mensagem };
}

export const valores = (evento: FormEvent<HTMLFormElement>) => {
  evento.preventDefault();
  return Object.fromEntries(new FormData(evento.currentTarget)) as Record<string, string>;
};

export function useVinculos() {
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const [escolhido, setEscolhido] = useState<number | null>(null);
  useEffect(() => {
    api<Vinculo[]>('GET', '/vinculos').then(setVinculos).catch(() => setVinculos([]));
  }, []);
  const atual = vinculos.find((v) => v.id === escolhido) ?? null;
  const seletor = (
    <label className="seletor">
      Turma e disciplina
      <select value={escolhido ?? ''} onChange={(e) => setEscolhido(Number(e.target.value) || null)}>
        <option value="">Escolha…</option>
        {vinculos.map((v) => (
          <option key={v.id} value={v.id}>{v.turma} ({v.ano}) · {v.disciplina} · {v.professor}</option>
        ))}
      </select>
    </label>
  );
  return { atual, seletor };
}

const TONS: Record<string, string> = {
  aprovado: 'bom', aprovada: 'bom', aberto: 'bom', presente: 'bom', ativo: 'bom',
  reprovado: 'ruim', recusada: 'ruim', falta: 'ruim',
};

/** Estado em destaque; o texto sempre acompanha a cor. */
export const Selo = ({ texto }: { texto: string }) => <span className={`selo ${TONS[texto] ?? 'espera'}`}>{texto}</span>;

/** Nota em vermelho quando fica abaixo da média (60% do que vale). O sublinhado evita depender só da cor. */
export function Nota({ valor, minimo }: { valor: number; minimo: number }) {
  const texto = valor.toLocaleString('pt-BR');
  if (valor >= minimo) return <>{texto}</>;
  return <span className="abaixo" title="Abaixo da média">{texto}<span className="so-leitor"> (abaixo da média)</span></span>;
}

export interface ResumoFrequencia { percentual: number | null; faltas: number; atingeMinimo: boolean | null }

/** Frequência do aluno no ano; em vermelho quando está abaixo do mínimo exigido. */
export function Frequencia({ valor }: { valor: ResumoFrequencia }) {
  if (valor.percentual === null) return <>—</>;
  const texto = `${valor.percentual.toLocaleString('pt-BR')}% (${valor.faltas} ${valor.faltas === 1 ? 'falta' : 'faltas'})`;
  if (valor.atingeMinimo !== false) return <>{texto}</>;
  return <span className="abaixo" title="Abaixo da frequência mínima">{texto}<span className="so-leitor"> (abaixo da frequência mínima)</span></span>;
}
