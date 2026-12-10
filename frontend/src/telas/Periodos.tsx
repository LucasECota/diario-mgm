import { useCallback, useEffect, useState } from 'react';
import { api, type Usuario } from '../api';
import { Selo, useAcao } from '../comum';
import { Icone } from '../icones';
import type { Liberacao } from '../liberacoes';
import { Pedidos } from './Pedidos';

interface Periodo { bimestre: number; fechado: boolean }
export function Periodos({ usuario }: { usuario: Usuario }) {
  const ano = new Date().getFullYear(); // só o ano letivo atual; os anteriores ficam no histórico
  const [periodos, setPeriodos] = useState<Periodo[]>([]);
  const [pedidos, setPedidos] = useState<Liberacao[]>([]);
  const { executar, mensagem } = useAcao();
  const gestao = usuario.papel === 'gestao';

  const carregar = useCallback(() => executar(async () => {
    setPeriodos(await api('GET', `/historico/periodos/${ano}`));
    setPedidos(await api('GET', '/notas/liberacoes'));
  }), [ano, executar]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const agir = async (caminho: string, metodo: string, corpo: unknown, sucesso?: string) => {
    if (!(await executar(() => api(metodo, caminho, corpo)))) return;
    await carregar();
    if (sucesso) await executar(async () => {}, sucesso); // depois de recarregar, que limpa a mensagem
  };

  return (
    <>
      {mensagem}
      <ul className="lista">
        {periodos.map((p) => (
          <li key={p.bimestre}>
            <span>{p.bimestre}º bimestre</span>
            <Selo texto={p.fechado ? 'fechado' : 'aberto'} />
            {gestao && (
              <button className={`pequeno ${p.fechado ? 'positivo' : 'alerta'}`} onClick={() => {
                const pergunta = p.fechado ? 'Reabrir' : 'Fechar';
                if (window.confirm(`${pergunta} o ${p.bimestre}º bimestre de ${ano}?`)) void agir('/historico/periodos', 'PUT', { ano, bimestre: p.bimestre, fechado: !p.fechado });
              }}>
                <Icone nome={p.fechado ? 'reabrir' : 'fechar'} />{p.fechado ? 'Reabrir' : 'Fechar'}
              </button>
            )}
          </li>
        ))}
      </ul>
      <Pedidos usuario={usuario} pedidos={pedidos} agir={(caminho, corpo, sucesso) => agir(caminho, 'PATCH', corpo, sucesso)} />
    </>
  );
}
