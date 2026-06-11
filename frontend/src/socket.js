import { io } from "socket.io-client";

const socket = io("http://localhost:3001", {
  autoConnect: false, 
});

export function configurarToken(token) {
  socket.auth = { token };
}

export function limparToken() {
  socket.auth = {};
}

export default socket;
