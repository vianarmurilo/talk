const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

const app = express();
app.use(cors());
app.use(express.json());

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

const usuariosCadastrados = new Map();

const sessoesAtivas = new Map();

const usuariosOnline = new Map();

const usuariosConectados = new Map();

const salasAtivas = new Map();

const salasFixas = ["Geral", "Tecnologia", "Design", "Projetos", "Random"];
const salasFixasChaves = new Set(salasFixas.map((sala) => chaveSala(sala)));

function limparTexto(valor) {
  return String(valor ?? "").trim();
}

function chaveUsuario(nome) {
  return limparTexto(nome).toLowerCase();
}

function chaveSala(nomeSala) {
  return limparTexto(nomeSala).toLowerCase();
}

function gerarToken() {
  return crypto.randomBytes(24).toString("hex");
}

function criarRespostaUsuario(nome, token) {
  return {
    token,
    usuario: { nome },
  };
}

function listarSalasAtivas() {
  const salas = new Map();

  salasFixas.forEach((nomeSala) => {
    const chave = chaveSala(nomeSala);
    const salaAtiva = salasAtivas.get(chave);

    salas.set(chave, {
      nome: nomeSala,
      usuarios: salaAtiva ? salaAtiva.membros.size : 0,
    });
  });

  [...salasAtivas.entries()].forEach(([chave, sala]) => {
    if (!salas.has(chave)) {
      salas.set(chave, {
        nome: sala.nome,
        usuarios: sala.membros.size,
      });
    }
  });

  return [...salas.values()]
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

function listarUsuariosDaSala(salaChave) {
  const sala = salasAtivas.get(salaChave);
  if (!sala) return [];

  return [...sala.membros]
    .map((socketId) => usuariosConectados.get(socketId)?.nome)
    .filter(Boolean);
}

function obterOuCriarSala(nomeSala) {
  const nomeLimpo = limparTexto(nomeSala);
  const chave = chaveSala(nomeLimpo);

  if (!chave) {
    return null;
  }

  const salaExistente = salasAtivas.get(chave);
  if (salaExistente) {
    return { chave, nome: salaExistente.nome, criada: false };
  }

  salasAtivas.set(chave, {
    nome: nomeLimpo,
    membros: new Set(),
    fixa: salasFixasChaves.has(chave),
  });

  return { chave, nome: nomeLimpo, criada: true };
}

function sairDaSala(socket, { anunciar = true } = {}) {
  const usuario = usuariosConectados.get(socket.id);
  if (!usuario) return null;

  const sala = salasAtivas.get(usuario.salaChave);
  if (sala) {
    sala.membros.delete(socket.id);

    if (anunciar) {
      socket.to(usuario.sala).emit("usuario_saiu", {
        nome: usuario.nome,
        sala: usuario.sala,
      });
    }

    if (sala.membros.size === 0 && !sala.fixa) {
      salasAtivas.delete(usuario.salaChave);
    }
  }

  usuariosConectados.delete(socket.id);
  return usuario;
}

function emitirSalasAtualizadas() {
  io.emit("salas_atualizadas", listarSalasAtivas());
}

function validarSessao(token) {
  const tokenLimpo = limparTexto(token);
  if (!tokenLimpo) return null;

  return sessoesAtivas.get(tokenLimpo) || null;
}

function registrarSessao(nome) {
  const token = gerarToken();
  const usernameKey = chaveUsuario(nome);

  sessoesAtivas.set(token, {
    nome,
    usernameKey,
  });

  return token;
}

function nomeJaOnline(usernameKey) {
  return usuariosOnline.has(usernameKey);
}

app.get("/", (req, res) => {
  res.json({ status: "ok", salas: listarSalasAtivas() });
});

app.get("/salas", (req, res) => {
  res.json({ salas: listarSalasAtivas() });
});

app.get("/auth/sessao", (req, res) => {
  const sessao = validarSessao(req.query.token);

  if (!sessao) {
    res.status(401).json({ erro: "Sessão inválida." });
    return;
  }

  res.json({ usuario: { nome: sessao.nome } });
});

app.post("/auth/cadastrar", async (req, res) => {
  const nome = limparTexto(req.body?.nome);
  const senha = limparTexto(req.body?.senha);
  const usernameKey = chaveUsuario(nome);

  if (!nome || nome.length < 2 || !senha || senha.length < 4) {
    res.status(400).json({ erro: "Informe nome e senha válidos." });
    return;
  }

  if (usuariosCadastrados.has(usernameKey)) {
    res.status(409).json({ erro: "Esse nome de usuário já existe." });
    return;
  }

  const senhaHash = await bcrypt.hash(senha, 10);
  usuariosCadastrados.set(usernameKey, { nome, senhaHash });

  const token = registrarSessao(nome);
  res.status(201).json(criarRespostaUsuario(nome, token));
});

app.post("/auth/login", async (req, res) => {
  const nome = limparTexto(req.body?.nome);
  const senha = limparTexto(req.body?.senha);
  const usernameKey = chaveUsuario(nome);

  if (!nome || !senha) {
    res.status(400).json({ erro: "Informe nome e senha." });
    return;
  }

  const usuario = usuariosCadastrados.get(usernameKey);
  if (!usuario) {
    res.status(404).json({ erro: "Usuário não encontrado. Crie uma conta primeiro." });
    return;
  }

  const senhaValida = await bcrypt.compare(senha, usuario.senhaHash);
  if (!senhaValida) {
    res.status(401).json({ erro: "Senha incorreta." });
    return;
  }

  if (nomeJaOnline(usernameKey)) {
    res.status(409).json({ erro: "Esse usuário já está conectado em outra sessão." });
    return;
  }

  const token = registrarSessao(usuario.nome);
  res.json(criarRespostaUsuario(usuario.nome, token));
});

app.post("/auth/logout", (req, res) => {
  const token = limparTexto(req.body?.token);

  if (token && sessoesAtivas.has(token)) {
    sessoesAtivas.delete(token);
  }

  res.json({ ok: true });
});

// Retorna lista de usuários de uma sala
app.get("/sala/:nome/usuarios", (req, res) => {
  const { nome } = req.params;
  const usuarios = listarUsuariosDaSala(chaveSala(nome));
  res.json({ sala: nome, usuarios });
});

// ─── Lógica Socket.io ─────────────────────────────────────────────────────────
io.on("connection", (socket) => {
  console.log(`[+] Socket conectado: ${socket.id}`);

  socket.emit("salas_atualizadas", listarSalasAtivas());

  const sessao = validarSessao(socket.handshake.auth?.token);
  if (!sessao) {
    socket.emit("erro", { mensagem: "Sessão inválida. Faça login novamente." });
    socket.disconnect(true);
    return;
  }

  if (nomeJaOnline(sessao.usernameKey)) {
    socket.emit("erro", { mensagem: "Esse usuário já está conectado." });
    socket.disconnect(true);
    return;
  }

  usuariosOnline.set(sessao.usernameKey, socket.id);
  socket.data.nomeUsuario = sessao.nome;
  socket.data.usernameKey = sessao.usernameKey;

  // ── 1. Entrar em uma sala ──────────────────────────────────────────────────
  socket.on("entrar_sala", ({ sala }) => {
    const nomeLimpo = socket.data.nomeUsuario;
    const salaLimpa = limparTexto(sala);

    if (!nomeLimpo || nomeLimpo.length < 2 || !salaLimpa) {
      socket.emit("erro", { mensagem: "Nome ou sala inválidos." });
      return;
    }

    const salaDestino = obterOuCriarSala(salaLimpa);
    if (!salaDestino) {
      socket.emit("erro", { mensagem: "Nome ou sala inválidos." });
      return;
    }

    const dadosAnteriores = usuariosConectados.get(socket.id);
    if (dadosAnteriores && dadosAnteriores.salaChave === salaDestino.chave) {
      socket.emit("sala_confirmada", {
        sala: dadosAnteriores.sala,
        usuarios: listarUsuariosDaSala(dadosAnteriores.salaChave),
        salas: listarSalasAtivas(),
        criada: false,
      });
      return;
    }

    if (dadosAnteriores) {
      socket.leave(dadosAnteriores.sala);
      sairDaSala(socket, { anunciar: true });
    }

    // Registra o usuário e entra na sala do Socket.io
    const salaFinal = salaDestino.nome;
    const chaveFinal = salaDestino.chave;
    usuariosConectados.set(socket.id, {
      nome: nomeLimpo,
      sala: salaFinal,
      salaChave: chaveFinal,
    });

    const salaRegistro = salasAtivas.get(chaveFinal);
    salaRegistro.membros.add(socket.id);
    socket.join(salaFinal);

    console.log(`[sala] ${nomeLimpo} entrou em "${salaFinal}"`);

    // Avisa todos na sala (exceto o próprio) que alguém entrou
    socket.to(salaFinal).emit("usuario_entrou", { nome: nomeLimpo, sala: salaFinal });

    emitirSalasAtualizadas();

    // Confirma para o próprio usuário que entrou com sucesso
    socket.emit("sala_confirmada", {
      sala: salaFinal,
      usuarios: listarUsuariosDaSala(chaveFinal),
      salas: listarSalasAtivas(),
      criada: salaDestino.criada,
    });
  });

  // ── 2. Enviar mensagem ─────────────────────────────────────────────────────
  socket.on("enviar_mensagem", ({ texto }) => {
    const usuario = usuariosConectados.get(socket.id);

    if (!usuario) {
      socket.emit("erro", { mensagem: "Entre em uma sala antes de enviar mensagens." });
      return;
    }

    if (!texto || texto.trim() === "") {
      socket.emit("erro", { mensagem: "Mensagem não pode ser vazia." });
      return;
    }

    const mensagem = {
      id: Date.now(),
      nome: usuario.nome,
      texto: texto.trim(),
      sala: usuario.sala,
      hora: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    };

    console.log(`[msg] [${usuario.sala}] ${usuario.nome}: ${texto.trim()}`);

    // Envia para TODOS na sala (incluindo o remetente)
    io.to(usuario.sala).emit("nova_mensagem", mensagem);
  });

  // ── 3. Indicador "está digitando" ─────────────────────────────────────────
  socket.on("digitando", ({ digitando }) => {
    const usuario = usuariosConectados.get(socket.id);
    if (!usuario) return;

    // Avisa os outros na sala (não o próprio usuário)
    socket.to(usuario.sala).emit("usuario_digitando", {
      nome: usuario.nome,
      digitando,
    });
  });

  // ── 4. Desconexão ──────────────────────────────────────────────────────────
  socket.on("disconnect", () => {
    const usuario = usuariosConectados.get(socket.id);

    if (usuario) {
      console.log(`[-] ${usuario.nome} desconectou de "${usuario.sala}"`);
      sairDaSala(socket, { anunciar: true });
      emitirSalasAtualizadas();
    } else {
      console.log(`[-] Socket desconectado: ${socket.id}`);
    }

    if (sessao?.usernameKey && usuariosOnline.get(sessao.usernameKey) === socket.id) {
      usuariosOnline.delete(sessao.usernameKey);
    }
  });
});

// ─── Inicia o servidor ────────────────────────────────────────────────────────
const PORTA = process.env.PORT || 3001;
httpServer.listen(PORTA, () => {
  console.log(`\n🚀 Servidor rodando em http://localhost:${PORTA}`);
  console.log(`   Salas dinâmicas prontas para uso\n`);
});
