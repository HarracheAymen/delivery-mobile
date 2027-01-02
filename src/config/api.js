import axios from 'axios';
import { io } from 'socket.io-client';

export const BASE_URL = 'https://fort4food-backend.onrender.com';

export const api = axios.create({
  baseURL: `${BASE_URL}/api`,
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const socket = io(BASE_URL, {
  autoConnect: false,
  reconnection: true,
  reconnectionDelay: 2000,
});

export const setAuthToken = (token) => {
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
    socket.auth = { token };
  } else {
    delete api.defaults.headers.common.Authorization;
    socket.auth = {};
  }
};