import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { AUTH_API_ENDPOINT, TOKEN_STORAGE_KEY } from "../config/config";

const decodeJwtPayload = (token) => {
  try {
    const payload = token.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json);
  } catch {
    return null;
  }
};

const buildUserFromToken = (token) => {
  const payload = decodeJwtPayload(token);
  if (!payload?.sub) return null;
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp && payload.exp < now) return null;
  return {
    userId: payload.sub,
    username: payload.username,
    displayName: payload.displayName,
    isOnline: true,
  };
};

export function useAuthUser() {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      const restored = buildUserFromToken(token);
      setUser(restored);
    }
    setIsLoading(false);
  }, []);

  const persistSession = useCallback((token, authUser) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
    setUser(authUser);
  }, []);

  const login = useCallback(async ({ username, password }) => {
    const { data } = await axios.post(`${AUTH_API_ENDPOINT}/login`, {
      username,
      password,
    });
    persistSession(data.token, data.user);
    return data.user;
  }, [persistSession]);

  const register = useCallback(async ({ username, displayName, password }) => {
    const { data } = await axios.post(`${AUTH_API_ENDPOINT}/register`, {
      username,
      displayName,
      password,
    });
    persistSession(data.token, data.user);
    return data.user;
  }, [persistSession]);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setUser(null);
  }, []);

  return {
    user,
    isAuthenticated: Boolean(user),
    isLoading,
    login,
    register,
    logout,
  };
}
