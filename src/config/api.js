import axios from 'axios';
import { io } from 'socket.io-client';

export const BASE_URL = 'http://192.168.1.11:5050';

export const api = axios.create({
  baseURL: `${BASE_URL}/api`,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const socket = io(BASE_URL, {
  autoConnect: false,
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