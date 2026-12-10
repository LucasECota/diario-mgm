// Lançamento de nota. Em bimestre fechado, o professor marca a caixa, justifica e envia um pedido à coordenação.
import { useCallback, useEffect, useState } from 'react';
import { api, type Usuario, type Vinculo } from '../api';
import { valores } from '../comum';
import { Icone } from '../icones';
import type { Liberacao } from '../liberacoes';

const numero = (v: string) => (v === '' ? null : Number(v.replace(',', '.')));
const PRAZO_DA_LIBERACAO_ANTIGA = 48 * 60 * 60 * 1000;

export function FormularioNota({ usuario, vinculo, alunos, executar, aoSalvar }: {
  usuario: Usuario; vinculo: Vinculo; alunos: { alunoId: number; nome: string }[];
  executar: (acao: () => Promise<unknown>, sucesso?: string) => Promise<boolean>; aoSalvar: () => Promise<void>;
}) {
  const professor = usuario.papel === 'professor';
  const [bimestre, setBimestre] = useState(1);
  const [pedir, setPedir] = useState(false);
  const [justificativa, setJustificativa] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [fechados, setFechados] = useState<number[]>([]);
  const [pedidos, setPedidos] = useState<Liberacao[]>([]);

  const consultar = useCallback(async () => {
    const periodos = await api<{ bimestre: number; fechado: boolean }[]>('GET', `/historico/periodos/${vinculo.ano}`);
    setFechados(periodos.filter((p) => p.fechado).map((p) => p.bimestre));
    if (professor) setPedidos(await api('GET', '/notas/liberacoes'));
  }, [vinculo.ano, professor]);

  useEffect(() => {
    consultar().catch(() => {}); // são só dicas: o servidor confere tudo de novo ao salvar
  }, [consultar]);

  const fechado = fechados.includes(bimestre);
  // Liberação concedida no formato antigo: o professor ainda altera direto, com justificativa.
  const liberado = fechado && pedidos.some((p) => p.alunoId === null && p.situacao === 'aprovada'
    && p.turmaId === vinculo.turmaId && p.disciplinaId === vinculo.disciplinaId && p.bimestre === bimestre
    && Date.now() - new Date(p.decididaEm!).getTime() <= PRAZO_DA_LIBERACAO_ANTIGA);
  const justificavel = !professor || pedir || liberado;
  const faltaJustificar = pedir && !justificativa.trim();

  return (
    <form onSubmit={async (evento) => {
      const d = valores(evento);
      const formulario = evento.currentTarget;
      if (faltaJustificar) return;
      const corpo = {
        turmaId: vinculo.turmaId, disciplinaId: vinculo.disciplinaId, alunoId: Number(d.alunoId),
        bimestre, nota: numero(d.nota), recuperacao: numero(d.recuperacao),
        justificativa: justificavel && justificativa.trim() ? justificativa : undefined,
      };
      setEnviando(true);
      const deuCerto = pedir
        ? await executar(() => api('POST', '/notas/liberacoes', corpo),
          'Pedido enviado à coordenação. A nota só muda se ele for aceito; acompanhe em Períodos.')
        : await executar(() => api('PUT', '/notas', corpo), 'Nota salva.');
      setEnviando(false);
      if (deuCerto && pedir) {
        formulario.reset();
        setPedir(false);
        setJustificativa('');
      }
      consultar().catch(() => {});
      if (deuCerto) await aoSalvar();
    }}>
      <label>Aluno
        <select name="alunoId" required>
          <option value="">Escolha…</option>
          {alunos.map((a) => <option key={a.alunoId} value={a.alunoId}>{a.nome}</option>)}
        </select>
      </label>
      <label>Bimestre
        <select name="bimestre" value={bimestre} onChange={(e) => setBimestre(Number(e.target.value))}>
          {[1, 2, 3, 4].map((b) => <option key={b} value={b}>{b}{fechados.includes(b) ? ' (fechado)' : ''}</option>)}
        </select>
      </label>
      <label>Nota do bimestre<input name="nota" inputMode="decimal" required placeholder="De 0 a 25. Ex.: 14,5" autoComplete="off" pattern="\d{1,2}([.,]\d{1,2})?" title="De 0 a 25, com até 2 casas decimais" /></label>
      <label>Nota da prova de recuperação<input name="recuperacao" inputMode="decimal" placeholder="Deixe vazio se não fez" autoComplete="off" pattern="\d{1,2}([.,]\d{1,2})?" title="De 0 a 25, com até 2 casas decimais" /></label>
      {professor && (
        <div className="pedir-liberacao">
          <label className="marca">
            <input type="checkbox" checked={pedir} onChange={(e) => setPedir(e.target.checked)} />
            Pedir liberação (período fechado)
          </label>
          <span className="dica" aria-live="polite">
            {liberado ? `A coordenação liberou o ${bimestre}º bimestre: salve a nota com a justificativa.`
              : fechado ? `O ${bimestre}º bimestre está fechado: ${pedir
                ? 'escreva a justificativa e envie o pedido.' : 'marque a caixa para pedir a alteração à coordenação.'}`
                : pedir ? `O ${bimestre}º bimestre está aberto: não precisa de pedido, é só salvar.` : ''}
          </span>
        </div>
      )}
      <label>{professor ? 'Justificativa' : 'Justificativa (período fechado)'}
        <input name="justificativa" value={justificavel ? justificativa : ''} disabled={!justificavel} required={pedir}
          maxLength={500} placeholder={justificavel ? 'Explique o motivo da alteração' : 'Marque a caixa para escrever'}
          onChange={(e) => setJustificativa(e.target.value)} />
      </label>
      <button type="submit" disabled={enviando || faltaJustificar}>
        <Icone nome={pedir ? 'enviar' : 'salvar'} />{pedir ? 'Enviar pedido' : 'Salvar nota'}
      </button>
    </form>
  );
}
