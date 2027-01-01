import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, setAuthToken, socket } from '../config/api';

const AuthContext = createContext(null);
const TOKEN_KEY = '@quickdelivery_token';
const USER_KEY = '@quickdelivery_user';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(async () => {
    if (socket.connected) socket.disconnect();
    setAuthToken(null);
    setToken(null);
    setUser(null);
    await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]);
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await api.get('/auth/me');
    const freshUser = res.data?.user || res.data?.data?.user;
    if (freshUser) {
      setUser(freshUser);
      await AsyncStorage.setItem(USER_KEY, JSON.stringify(freshUser));
      if (!socket.connected) {
        socket.connect();
      }
    }
    return freshUser;
  }, []);

  useEffect(() => {
    const interceptorId = api.interceptors.response.use(
      (res) => res,
      async (error) => {
        const status = error.response?.status;
        const url = error.config?.url || '';
        const isAuthRoute = url.includes('/auth/login') || url.includes('/auth/register');

        if (status === 401 && !isAuthRoute) {
          await logout();
        }
        return Promise.reject(error);
      }
    );

    const onConnectError = (err) => {
      console.warn('Socket auth/connect error:', err?.message);
    };
    socket.on('connect_error', onConnectError);

    return () => {
      api.interceptors.response.eject(interceptorId);
      socket.off('connect_error', onConnectError);
    };
  }, [logout]);

  useEffect(() => {
    const restoreSession = async () => {
      try {
        const [savedToken, savedUser] = await AsyncStorage.multiGet([TOKEN_KEY, USER_KEY]);
        const storedToken = savedToken[1];
        const storedUser = savedUser[1] ? JSON.parse(savedUser[1]) : null;

        if (storedToken && storedUser) {
          setAuthToken(storedToken);
          setToken(storedToken);
          setUser(storedUser);
          if (socket.connected) socket.disconnect();
          socket.connect();

          // Sync latest role / isApproved status in the background
          try {
            const res = await api.get('/auth/me');
            const freshUser = res.data?.user || res.data?.data?.user;
            if (freshUser) {
              setUser(freshUser);
              await AsyncStorage.setItem(USER_KEY, JSON.stringify(freshUser));
            }
          } catch (syncErr) {
            console.warn('Profile sync skipped:', syncErr?.message);
          }
        }
      } catch (err) {
        console.warn('Session restore error:', err?.message);
      } finally {
        setLoading(false);
      }
    };

    restoreSession();

    return () => {
      if (socket.connected) socket.disconnect();
    };
  }, []);

  const persistSession = async (newToken, newUser) => {
    setAuthToken(newToken);
    setToken(newToken);
    setUser(newUser);
    await AsyncStorage.multiSet([
      [TOKEN_KEY, newToken],
      [USER_KEY, JSON.stringify(newUser)],
    ]);
    if (socket.connected) socket.disconnect();
    socket.connect();
  };

  const login = async (phone, password) => {
    const res = await api.post('/auth/login', { phone: phone.trim(), password });
    const data = res.data?.data || res.data;
    const newToken = data?.token;
    const newUser = data?.user || { phone: phone.trim() };

    if (!newToken) {
      throw new Error('Aucun token JWT retourné par le serveur.');
    }

    await persistSession(newToken, newUser);
    return newUser;
  };

  const register = async ({ name, phone, password, role }) => {
    const res = await api.post('/auth/register', {
      fullName: name.trim(),
      phone: phone.trim(),
      password,
      role,
    });
    const data = res.data?.data || res.data;
    const newToken = data?.token;
    const newUser = data?.user;

    if (newToken && newUser) {
      await persistSession(newToken, newUser);
      return newUser;
    }

    return login(phone, password);
  };

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, register, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);