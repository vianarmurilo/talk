import { useEffect, useState } from "react";
import "./Login.css";

const API_BASE = "http://localhost:3001";

export default function Login({ onAutenticar }) {
  const [nome, setNome] = useState("");
  const [senha, setSenha] = useState("");
  const [modo, setModo] = useState("login");
  const [sala, setSala] = useState("Geral");
  const [salas, setSalas] = useState([]);
  const [carregandoSalas, setCarregandoSalas] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");

  async function carregarSalas(estado = { ativo: true }) {
    try {
      const resposta = await fetch(`${API_BASE}/salas`);
      const dados = await resposta.json();

      if (!estado.ativo) {
        return;
      }

      setSalas(Array.isArray(dados.salas) ? dados.salas : []);
    } catch {
      if (estado.ativo) {
        setSalas([]);
      }
    } finally {
      if (estado.ativo) {
        setCarregandoSalas(false);
      }
    }
  }

  useEffect(() => {
    const estado = { ativo: true };

    carregarSalas(estado);

    return () => {
      estado.ativo = false;
    };
  }, []);

  function handleSubmit(e) {
    e.preventDefault();
    const nomeLimpo = nome.trim();
    const senhaLimpa = senha.trim();
    const salaLimpa = sala.trim();

    if (nomeLimpo.length < 2) {
      setErro("Nome precisa ter ao menos 2 caracteres.");
      return;
    }

    if (senhaLimpa.length < 4) {
      setErro("Senha precisa ter ao menos 4 caracteres.");
      return;
    }

    if (salaLimpa.length < 2) {
      setErro("Digite o nome de uma sala para criar ou entrar.");
      return;
    }

    setErro("");
    setEnviando(true);

    const rota = modo === "login" ? "/auth/login" : "/auth/cadastrar";

    fetch(`${API_BASE}${rota}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: nomeLimpo, senha: senhaLimpa }),
    })
      .then(async (resposta) => {
        const dados = await resposta.json().catch(() => ({}));

        if (!resposta.ok) {
          throw new Error(dados.erro || "Não foi possível autenticar.");
        }

        return dados;
      })
      .then((dados) => {
        onAutenticar({ ...dados, sala: salaLimpa });
      })
      .catch((erroFetch) => {
        setErro(erroFetch.message);
      })
      .finally(() => {
        setEnviando(false);
      });
  }

  return (
    <div className="login-bg">
      <div className="login-card">
        <div className="login-logo">
          <span className="logo-talk">TALK</span>
          <span className="logo-dot">.</span>
        </div>
        <p className="login-sub">chat em tempo real</p>

        <div className="login-toggle">
          <button
            type="button"
            className={modo === "login" ? "ativo" : ""}
            onClick={() => setModo("login")}
          >
            entrar
          </button>
          <button
            type="button"
            className={modo === "cadastro" ? "ativo" : ""}
            onClick={() => setModo("cadastro")}
          >
            criar conta
          </button>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <div className="field">
            <label htmlFor="nome">seu nome</label>
            <input
              id="nome"
              type="text"
              placeholder="como quer ser chamado?"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              maxLength={20}
              autoFocus
            />
          </div>

          <div className="field">
            <label htmlFor="senha">senha</label>
            <input
              id="senha"
              type="password"
              placeholder="sua senha"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              maxLength={32}
            />
          </div>

          <div className="field">
            <label htmlFor="sala">sala</label>
            <input
              id="sala"
              type="text"
              placeholder="crie ou entre em uma sala"
              value={sala}
              onChange={(e) => setSala(e.target.value)}
              maxLength={30}
            />
          </div>

          <div className="salas-ativas">
            <div className="salas-cabecalho">
              <span className="salas-label">salas abertas</span>
              <button
                type="button"
                className="salas-refresh"
                onClick={() => {
                  setCarregandoSalas(true);
                  carregarSalas();
                }}
              >
                atualizar
              </button>
            </div>

            {carregandoSalas ? (
              <p className="salas-vazio">carregando salas...</p>
            ) : salas.length > 0 ? (
              <div className="salas-lista">
                {salas.map((item) => (
                  <button
                    key={item.nome}
                    type="button"
                    className={`sala-card ${sala === item.nome ? "ativa" : ""}`}
                    onClick={() => setSala(item.nome)}
                  >
                    <span className="sala-card-nome"># {item.nome}</span>
                    <span className="sala-card-usuarios">{item.usuarios} online</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="salas-vazio">nenhuma sala aberta agora. Crie a primeira.</p>
            )}
          </div>

          {erro && <p className="login-erro">{erro}</p>}

          <button type="submit" className="btn-entrar" disabled={enviando}>
            {enviando ? "aguarde..." : modo === "login" ? "entrar" : "criar conta"}
          </button>
        </form>
      </div>
    </div>
  );
}
