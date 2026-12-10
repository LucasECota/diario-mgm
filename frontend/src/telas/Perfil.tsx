import { useEffect, useState } from 'react';
import { api, type Usuario, type Vinculo } from '../api';
import { Selo, useAcao } from '../comum';

const PERMISSOES = {
  gestao: [
    'Cadastrar, inativar e excluir (quando não há histórico) alunos, turmas, disciplinas e salas',
    'Cadastrar, editar, desativar e excluir professores e coordenadores, na página Equipe',
    'Matricular alunos, em Cadastros, e definir as turmas de cada professor, na página Equipe',
    'Corrigir chamadas e lançar notas de qualquer turma',
    'Fechar bimestres e aceitar ou recusar pedidos de alteração de nota',
    'Emitir boletins e históricos escolares',
  ],
  professor: [
    'Fazer a chamada das suas turmas',
    'Lançar notas das suas turmas e disciplinas',
    'Pedir à coordenação a alteração de uma nota em bimestre fechado',
  ],
};

/** Dados de quem está usando o sistema e o que o seu perfil permite. */
export function Perfil({ usuario }: { usuario: Usuario }) {
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const { executar, mensagem } = useAcao();
  const professor = usuario.papel === 'professor';

  useEffect(() => {
    if (professor) void executar(async () => setVinculos(await api<Vinculo[]>('GET', '/vinculos?atual=1')));
  }, [professor, executar]);

  const anos = [...new Set(vinculos.map((v) => v.ano))];

  return (
    <>
      {mensagem}
      <section className="cartao perfil">
        <span className="avatar grande" aria-hidden="true">{usuario.nome.charAt(0).toUpperCase()}</span>
        <dl>
          <div><dt>Nome</dt><dd>{usuario.nome}</dd></div>
          <div><dt>Login</dt><dd>{usuario.login}</dd></div>
          <div><dt>Perfil</dt><dd>{professor ? 'Professor' : 'Coordenação (gestão)'}</dd></div>
          <div><dt>Situação</dt><dd><Selo texto="ativo" /></dd></div>
        </dl>
      </section>

      <h3>O que você pode fazer</h3>
      <ul className="lista">
        {PERMISSOES[usuario.papel].map((p) => <li key={p}>{p}</li>)}
      </ul>

      {professor && (
        <>
          <h3>Suas turmas</h3>
          {anos.length === 0 && <p className="vazio">Você ainda não está vinculado a nenhuma turma. Procure a coordenação.</p>}
          {anos.map((ano) => (
            <details key={ano} className="cartao" open={ano === anos[0]}>
              <summary>Ano letivo {ano}</summary>
              <ul>
                {vinculos.filter((v) => v.ano === ano).map((v) => <li key={v.id}>{v.turma} · {v.disciplina}</li>)}
              </ul>
            </details>
          ))}
        </>
      )}
      <p className="dica">Para trocar seus dados ou a senha, procure a coordenação.</p>
    </>
  );
}
