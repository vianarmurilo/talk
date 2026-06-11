import { useEffect, useState } from "react";
import Login from "./Login";
import Chat from "./Chat";
import { limparToken } from "./socket";

const API_BASE = "http://localhost:3001";

export default function App() {
  const [usuario, setUsuario] = useState(null); 
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    const tokenSalvo = localStorage.getItem("talk_token");

    if (!tokenSalvo) {
      setCarregando(false);
      return;
    }

    async function carregarSessao() {
      try {
        const resposta = await fetch(`${API_BASE}/auth/sessao?token=${encodeURIComponent(tokenSalvo)}`);

        if (!resposta.ok) {
          throw new Error("sessao invalida");
        }

        const dados = await resposta.json();
        const salaSalva = localStorage.getItem("talk_sala") || "Geral";
        setUsuario({ nome: dados.usuario.nome, sala: salaSalva, token: tokenSalvo });
      } catch {
        localStorage.removeItem("talk_token");
        limparToken();
      } finally {
        setCarregando(false);
      }
    }

    carregarSessao();
  }, []);

  function handleAutenticar(dadosUsuario) {
    localStorage.setItem("talk_token", dadosUsuario.token);
    localStorage.setItem("talk_sala", dadosUsuario.sala);
    setUsuario(dadosUsuario);
  }

  function handleSair() {
    const tokenAtual = localStorage.getItem("talk_token");

    if (tokenAtual) {
      fetch(`${API_BASE}/auth/logout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: tokenAtual }),
      }).catch(() => {});
    }

    localStorage.removeItem("talk_token");
    localStorage.removeItem("talk_sala");
    limparToken();
    setUsuario(null);
  }

  if (carregando) {
    return <div className="login-bg"><div className="login-card">carregando...</div></div>;
  }

  if (!usuario) {
    return <Login onAutenticar={handleAutenticar} />;
  }

  return <Chat nome={usuario.nome} sala={usuario.sala} token={usuario.token} onSair={handleSair} />;
}
