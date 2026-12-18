import React, { createContext, useContext, useEffect, useState } from "react";
import { api, setOnSessionExpired } from "./api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);

  useEffect(() => {
    setOnSessionExpired(() => {
      setUser(null);
    });
    return () => {
      setOnSessionExpired(null);
    };
  }, []);

  useEffect(() => {
    let active = true;

    api
      .getMe({ skipSessionExpiredRedirect: true })
      .then((u) => {
        if (active) setUser(u);
      })
      .catch(() => {
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setIsLoadingUser(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const logout = async () => {
    await api.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isLoadingUser, setUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
