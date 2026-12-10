import { useEffect, useState } from 'react';
import { api, definirToken, temToken, type Usuario } from './api';
import { useAcao, valores } from './comum';
import { Icone, type NomeIcone } from './icones';
import { Avisos, type Liberacao } from './liberacoes';
import { Cadastros } from './telas/Cadastros';
import { Chamada } from './telas/Chamada';
import { Equipe } from './telas/Equipe';
import { Notas } from './telas/Notas';
import { Perfil } from './telas/Perfil';
import { Periodos } from './telas/Periodos';

function Entrada({ aoEntrar }: { aoEntrar: (u: Usuario) => void }) {
  const { executar, mensagem } = useAcao();
  const [mostrar, setMostrar] = useState(false);
  const [entrando, setEntrando] = useState(false);
  return (
    <div className="acesso">
      <section className="acesso-marca">
        <img src="/brasao.png" alt="Brasão da Escola Municipal Murillo Garcia Moreira" width={176} height={176} />
        <p className="acesso-escola">Escola Municipal<br />Murillo Garcia Moreira</p>
        <p className="acesso-lema">Educando gerações e construindo histórias!</p>
        <p className="acesso-cidade">Rio Piracicaba · MG</p>
      </section>
      <main className="acesso-formulario">
        <form className="coluna entrada" onSubmit={async (evento) => {
          const corpo = valores(evento);
          setEntrando(true);
          await executar(async () => {
            const r = await api<{ token: string; usuario: Usuario }>('POST', '/acesso/login', corpo);
            definirToken(r.token);
            aoEntrar(r.usuario);
          });
          setEntrando(false);
        }}>
          <div>
            <h1>DiárioMGM</h1>
            <p className="dica">Entre para acessar o diário escolar.</p>
          </div>
          <label>Login<input name="login" required autoComplete="username" autoFocus /></label>
          {/* O botão do olho fica fora do <label>, para o clique nele não ser repassado ao campo */}
          <div className="campo-senha">
            <label htmlFor="senha">Senha</label>
            <div>
              <input id="senha" name="senha" type={mostrar ? 'text' : 'password'} required autoComplete="current-password" />
              <button type="button" className="olho" aria-label={mostrar ? 'Ocultar senha' : 'Mostrar senha'}
                title={mostrar ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={mostrar} onClick={() => setMostrar(!mostrar)}>
                <Icone nome={mostrar ? 'olhoCortado' : 'olho'} />
              </button>
            </div>
          </div>
          {mensagem}
          <button type="submit" disabled={entrando}><Icone nome="entrar" />{entrando ? 'Entrando…' : 'Entrar'}</button>
          <p className="dica">Esqueceu a senha? Procure a coordenação.</p>
        </form>
      </main>
    </div>
  );
}

interface Secao { nome: string; icone: NomeIcone; descricao: string; gestao?: boolean }

const SECOES: Secao[] = [
  { nome: 'Cadastros', icone: 'cadastros', descricao: 'Alunos, turmas, disciplinas e salas.', gestao: true },
  { nome: 'Equipe', icone: 'equipe', descricao: 'Professores e coordenação: cadastre pessoas, defina as turmas de cada professor e controle quem entra no sistema.', gestao: true },
  { nome: 'Chamada', icone: 'chamada', descricao: 'Registre a presença de cada aula e consulte chamadas anteriores.' },
  { nome: 'Notas', icone: 'notas', descricao: 'Lance notas e acompanhe a situação dos alunos.' },
  { nome: 'Períodos', icone: 'periodos', descricao: 'Bimestres abertos, fechados e pedidos de liberação.' },
];

// Fica fora do menu: abre ao clicar no nome do usuário, no rodapé.
const PERFIL: Secao = { nome: 'Meu perfil', icone: 'perfil', descricao: 'Seus dados de acesso e o que você pode fazer no sistema.' };

export function App() {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [aba, setAba] = useState('');

  // Com uma sessão salva, espera a confirmação antes de decidir a tela: evita o login piscar ao recarregar.
  const [verificando, setVerificando] = useState(temToken);
  // Respostas da coordenação ainda não vistas pelo professor: conferidas ao entrar e a cada troca de tela.
  const [avisos, setAvisos] = useState<Liberacao[]>([]);

  useEffect(() => {
    if (usuario?.papel !== 'professor') {
      setAvisos([]);
      return;
    }
    api<Liberacao[]>('GET', '/notas/liberacoes/avisos').then(setAvisos).catch(() => {});
  }, [usuario, aba]);

  useEffect(() => {
    if (!temToken()) return;
    api<Usuario>('GET', '/acesso/eu')
      .then(setUsuario)
      .catch(() => definirToken(null))
      .finally(() => setVerificando(false));
  }, []);

  if (verificando) {
    return (
      <div className="carregando" role="status">
        <img src="/brasao.png" alt="" width={72} height={72} />
        <span>Carregando…</span>
      </div>
    );
  }

  if (!usuario) return <Entrada aoEntrar={(u) => { setAba(''); setUsuario(u); }} />;

  const gestao = usuario.papel === 'gestao';
  const secoes = SECOES.filter((s) => gestao || !s.gestao);
  const atual = aba === PERFIL.nome ? PERFIL : (secoes.find((s) => s.nome === aba) ?? secoes[0]);

  return (
    <div className="moldura">
      <a className="pular" href="#conteudo">Pular para o conteúdo</a>
      <header className="lateral">
        <div className="marca-sistema">
          <img src="/brasao.png" alt="" width={44} height={44} />
          <span><strong>DiárioMGM</strong><small>E. M. Murillo G. Moreira</small></span>
        </div>
        <nav aria-label="Seções">
          {secoes.map((s) => (
            <button key={s.nome} aria-current={s === atual ? 'page' : undefined} onClick={() => setAba(s.nome)}>
              <Icone nome={s.icone} />{s.nome}
              {s.nome === 'Períodos' && avisos.length > 0 && (
                <span className="contador">{avisos.length}<span className="so-leitor"> respostas novas</span></span>
              )}
            </button>
          ))}
        </nav>
        <div className="usuario">
          <button
            className="ver-perfil" onClick={() => setAba(PERFIL.nome)} title="Ver meu perfil"
            aria-current={atual === PERFIL ? 'page' : undefined}
          >
            <span className="avatar" aria-hidden="true">{usuario.nome.charAt(0).toUpperCase()}</span>
            <span className="quem">{usuario.nome}<small>{gestao ? 'Coordenação' : 'Professor'}</small></span>
            <span className="seta" aria-hidden="true">›</span>
          </button>
          <button className="sair" onClick={() => { definirToken(null); setUsuario(null); }}><Icone nome="sair" />Sair</button>
        </div>
      </header>
      <main id="conteudo">
        <div className="titulo-pagina">
          <h2>{atual.nome}</h2>
          <p>{atual.descricao}</p>
        </div>
        <Avisos avisos={avisos} aoDispensar={(id) => {
          setAvisos((lista) => lista.filter((a) => a.id !== id));
          api('PATCH', `/historico/liberacoes/${id}/lida`).catch(() => {});
        }} />
        {atual.nome === 'Cadastros' && <Cadastros />}
        {atual.nome === 'Equipe' && <Equipe usuario={usuario} />}
        {atual.nome === 'Chamada' && <Chamada usuario={usuario} />}
        {atual.nome === 'Notas' && <Notas usuario={usuario} />}
        {atual.nome === 'Períodos' && <Periodos usuario={usuario} />}
        {atual.nome === 'Meu perfil' && <Perfil usuario={usuario} />}
      </main>
    </div>
  );
}
