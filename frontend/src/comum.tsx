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
    <p role={aviso.erro ? 'alert' : 'status'} className={aviso.erro ? 'erro' : 'sucesso'}>{aviso.texto}</p>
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
    <label>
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
