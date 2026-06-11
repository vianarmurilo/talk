import { useEffect, useRef, useState } from "react";
import socket, { configurarToken } from "./socket";
import "./Chat.css";

export default function Chat({ nome, sala, token, onSair }) {
  const [salaAtiva, setSalaAtiva] = useState(sala);
  const [salasDisponiveis, setSalasDisponiveis] = useState([]);
  const [novaSala, setNovaSala] = useState("");
  const [mensagens, setMensagens] = useState([]);
  const [texto, setTexto] = useState("");
  const [usuarios, setUsuarios] = useState([]);
  const [digitando, setDigitando] = useState([]);
  const [conectado, setConectado] = useState(false);
  const bottomRef = useRef(null);
  const digitandoTimer = useRef(null);
  const salaAtivaRef = useRef(sala);

  useEffect(() => {
    salaAtivaRef.current = salaAtiva;
  }, [salaAtiva]);

  useEffect(() => {
    configurarToken(token);
    socket.connect();

    socket.on("connect", () => {
      setConectado(true);
      socket.emit("entrar_sala", { sala: salaAtivaRef.current });
    });

    socket.on("disconnect", () => setConectado(false));

    socket.on("salas_atualizadas", (salas) => {
      setSalasDisponiveis(Array.isArray(salas) ? salas : []);
    });

    socket.on("sala_confirmada", ({ sala: salaConfirmada, usuarios: usuariosDaSala }) => {
      setSalaAtiva(salaConfirmada);
      setUsuarios(usuariosDaSala);
      setMensagens([]);
      setDigitando([]);
      adicionarSistema(`Você entrou na sala ${salaConfirmada} 👋`);
    });

    socket.on("nova_mensagem", (msg) => {
      setMensagens((prev) => [...prev, { ...msg, tipo: "msg" }]);
    });

    socket.on("usuario_entrou", ({ nome: nomeUsuario }) => {
      setUsuarios((prev) => [...new Set([...prev, nomeUsuario])]);
      adicionarSistema(`${nomeUsuario} entrou na sala`);
    });

    socket.on("usuario_saiu", ({ nome: nomeUsuario }) => {
      setUsuarios((prev) => prev.filter((u) => u !== nomeUsuario));
      adicionarSistema(`${nomeUsuario} saiu da sala`);
    });

    socket.on("usuario_digitando", ({ nome: nomeUsuario, digitando: estaDigitando }) => {
      setDigitando((prev) =>
        estaDigitando ? [...new Set([...prev, nomeUsuario])] : prev.filter((u) => u !== nomeUsuario)
      );
    });

    socket.on("erro", ({ mensagem }) => {
      adicionarSistema(`⚠ ${mensagem}`);
    });

    return () => {
      socket.off("connect");
      socket.off("disconnect");
      socket.off("salas_atualizadas");
      socket.off("sala_confirmada");
      socket.off("nova_mensagem");
      socket.off("usuario_entrou");
      socket.off("usuario_saiu");
      socket.off("usuario_digitando");
      socket.off("erro");
      socket.disconnect();
    };
  }, [token]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensagens, digitando]);

  function adicionarSistema(textoSistema) {
    setMensagens((prev) => [
      ...prev,
      { id: Date.now() + Math.random(), tipo: "sistema", texto: textoSistema },
    ]);
  }

  function entrarNaSala(nomeSala) {
    const salaLimpa = String(nomeSala ?? "").trim();

    if (!salaLimpa || salaLimpa === salaAtiva) {
      return;
    }

    setSalaAtiva(salaLimpa);
    setMensagens([]);
    setUsuarios([]);
    setDigitando([]);
    socket.emit("entrar_sala", { sala: salaLimpa });
  }

  function handleNovaSala(e) {
    e.preventDefault();
    entrarNaSala(novaSala);
    setNovaSala("");
  }

  function enviarMensagem(e) {
    e.preventDefault();
    if (!texto.trim()) return;

    socket.emit("enviar_mensagem", { texto });
    setTexto("");
    socket.emit("digitando", { digitando: false });
    clearTimeout(digitandoTimer.current);
  }

  function handleDigitando(e) {
    setTexto(e.target.value);
    socket.emit("digitando", { digitando: true });

    clearTimeout(digitandoTimer.current);
    digitandoTimer.current = setTimeout(() => {
      socket.emit("digitando", { digitando: false });
    }, 1500);
  }

  function handleSair() {
    socket.disconnect();
    onSair();
  }

  return (
    <div className="chat-layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          TALK<span className="accent">.</span>
        </div>

        <div className="sidebar-section">
          <span className="sidebar-label">sala atual</span>
          <span className="sala-nome"># {salaAtiva || "Geral"}</span>
        </div>

        <div className="sidebar-section salas-section">
          <div className="sidebar-section-header">
            <span className="sidebar-label">salas</span>
            <span className="sidebar-helper">clique para navegar</span>
          </div>

          <ul className="room-list">
            {salasDisponiveis.map((room) => (
              <li key={room.nome}>
                <button
                  type="button"
                  className={`room-item ${salaAtiva === room.nome ? "ativo" : ""}`}
                  onClick={() => entrarNaSala(room.nome)}
                >
                  <span className="room-name"># {room.nome}</span>
                  <span className="room-count">{room.usuarios}</span>
                </button>
              </li>
            ))}
          </ul>

          <form className="room-create" onSubmit={handleNovaSala}>
            <input
              type="text"
              placeholder="nova sala"
              value={novaSala}
              onChange={(e) => setNovaSala(e.target.value)}
              maxLength={30}
            />
            <button type="submit">+ criar</button>
          </form>
        </div>

        <div className="sidebar-section">
          <span className="sidebar-label">online ({usuarios.length})</span>
          <ul className="user-list">
            {usuarios.map((u) => (
              <li key={u} className={u === nome ? "me" : ""}>
                <span className="dot" />
                {u === nome ? `${u} (você)` : u}
              </li>
            ))}
          </ul>
        </div>

        <button className="btn-sair" onClick={handleSair}>
          sair
        </button>

        <div className={`status ${conectado ? "ok" : "off"}`}>
          {conectado ? "conectado" : "reconectando..."}
        </div>
      </aside>

      <main className="chat-main">
        <header className="chat-header">
          <span className="header-sala"># {salaAtiva || "Geral"}</span>
          <span className="header-user">{nome}</span>
        </header>

        <div className="mensagens">
          {mensagens.map((m) =>
            m.tipo === "sistema" ? (
              <div key={m.id} className="msg-sistema">
                {m.texto}
              </div>
            ) : (
              <div
                key={m.id}
                className={`msg-balao ${m.nome === nome ? "proprio" : "outro"}`}
              >
                {m.nome !== nome && <span className="msg-autor">{m.nome}</span>}
                <div className="msg-bolha">
                  <span className="msg-texto">{m.texto}</span>
                  <span className="msg-hora">{m.hora}</span>
                </div>
              </div>
            )
          )}

          {digitando.length > 0 && (
            <div className="digitando">
              <span className="dots">
                <span />
                <span />
                <span />
              </span>
              {digitando.join(", ")} {digitando.length === 1 ? "está" : "estão"} digitando
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        <form className="chat-input-bar" onSubmit={enviarMensagem}>
          <input
            type="text"
            placeholder={`mensagem em #${salaAtiva || "Geral"}...`}
            value={texto}
            onChange={handleDigitando}
            maxLength={400}
            autoFocus
          />
          <button type="submit" disabled={!texto.trim()}>
            enviar
          </button>
        </form>
      </main>
    </div>
  );
}
