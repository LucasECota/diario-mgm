import { useEffect, useState } from 'react';
import { api, definirToken, temToken, type Usuario } from './api';
import { useAcao, valores } from './comum';
import { Cadastros, Contas, Organizacao } from './telas/Cadastros';
import { Chamada } from './telas/Chamada';
import { Notas } from './telas/Notas';
import { Periodos } from './telas/Periodos';

function Entrada({ aoEntrar }: { aoEntrar: (u: Usuario) => void }) {
  const { executar, mensagem } = useAcao();
  return (
    <form className="coluna" onSubmit={(evento) => {
      const corpo = valores(evento);
      void executar(async () => {
        const r = await api<{ token: string; usuario: Usuario }>('POST', '/acesso/login', corpo);
        definirToken(r.token);
        aoEntrar(r.usuario);
      });
    }}>
      <label>Login<input name="login" required autoComplete="username" /></label>
      <label>Senha<input name="senha" type="password" required autoComplete="current-password" /></label>
      <button type="submit">Entrar</button>
      {mensagem}
    </form>
  );
}

const ABAS = {
  gestao: ['Cadastros', 'Matrículas e vínculos', 'Contas', 'Chamada', 'Notas', 'Períodos'],
  professor: ['Chamada', 'Notas', 'Períodos'],
};

export function App() {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [aba, setAba] = useState('');

  useEffect(() => {
    if (temToken()) api<Usuario>('GET', '/acesso/eu').then(setUsuario).catch(() => definirToken(null));
  }, []);

  if (!usuario) {
    return (
      <main>
        <h1>DiárioMGM</h1>
        <Entrada aoEntrar={(u) => { setAba(''); setUsuario(u); }} />
      </main>
    );
  }

  const atual = aba || ABAS[usuario.papel][0];
  return (
    <main>
      <header>
        <h1>DiárioMGM</h1>
        <span>{usuario.nome}</span>
        <button onClick={() => { definirToken(null); setUsuario(null); }}>Sair</button>
      </header>
      <nav>
        {ABAS[usuario.papel].map((a) => (
          <button key={a} aria-pressed={a === atual} onClick={() => setAba(a)}>{a}</button>
        ))}
      </nav>
      <h2>{atual}</h2>
      {atual === 'Cadastros' && <Cadastros />}
      {atual === 'Matrículas e vínculos' && <Organizacao />}
      {atual === 'Contas' && <Contas />}
      {atual === 'Chamada' && <Chamada usuario={usuario} />}
      {atual === 'Notas' && <Notas usuario={usuario} />}
      {atual === 'Períodos' && <Periodos usuario={usuario} />}
    </main>
  );
}
