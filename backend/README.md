# Chat Backend – Socket.io

Backend de chat em tempo real com **Node.js**, **Express** e **Socket.io**.

O projeto usa salas dinâmicas: o usuário digita um nome, cria ou entra em uma sala e conversa em tempo real sem banco de dados.
Agora também existe autenticação simples com nome de usuário e senha, com bloqueio de nome duplicado enquanto a sessão está conectada.

## Como rodar

```bash
npm install
npm run dev   # com hot-reload (Node 18+)
# ou
npm start
```

Servidor sobe em `http://localhost:3001`.

---

## Eventos Socket.io

### 📤 Cliente → Servidor (emitir)

| Evento | Payload | Descrição |
|---|---|---|
| `entrar_sala` | `{ nome, sala }` | Entra ou cria uma sala |
| `enviar_mensagem` | `{ texto }` | Envia mensagem na sala atual |
| `digitando` | `{ digitando: boolean }` | Indica se está digitando |

### 📥 Servidor → Cliente (ouvir)

| Evento | Payload | Descrição |
|---|---|---|
| `salas_atualizadas` | `[{ nome, usuarios }]` | Lista de salas abertas |
| `sala_confirmada` | `{ sala, usuarios[] }` | Confirmação de entrada na sala |
| `nova_mensagem` | `{ id, nome, texto, sala, hora }` | Nova mensagem recebida |
| `usuario_entrou` | `{ nome, sala }` | Alguém entrou na sala |
| `usuario_saiu` | `{ nome, sala }` | Alguém saiu da sala |
| `usuario_digitando` | `{ nome, digitando }` | Indicador de digitação |
| `erro` | `{ mensagem }` | Erro de validação |

## Autenticação HTTP

| Método | Rota | Descrição |
|---|---|---|
| POST | `/auth/cadastrar` | Cria usuário com nome e senha |
| POST | `/auth/login` | Faz login com nome e senha |
| GET | `/auth/sessao?token=...` | Valida uma sessão salva |
| POST | `/auth/logout` | Invalida a sessão atual |

---

## Salas abertas
- A lista de salas é dinâmica e aparece em `GET /salas`.
- Uma sala sem usuários é removida automaticamente.

---

## Rotas HTTP

| Método | Rota | Descrição |
|---|---|---|
| GET | `/` | Health-check |
| GET | `/salas` | Lista salas abertas |
| GET | `/sala/:nome/usuarios` | Lista usuários de uma sala |
