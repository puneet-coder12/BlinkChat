import { io } from "socket.io-client";

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (import.meta.env.DEV ? "http://localhost:5000" : "");

const socket = io(SOCKET_URL, {
  withCredentials: true,
  autoConnect: false,
  auth: (cb) => {
    cb({ token: localStorage.getItem("token") });
  },
});

export default socket;