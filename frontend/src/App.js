import React from "react";
import AuthPage from "./pages/AuthPage/AuthPage";
import MainPage from "./pages/MainPage/MainPage";
import { useAuthUser } from "./hooks/useAuthUser";

function App() {
  const { isAuthenticated, isLoading, login, register } = useAuthUser();

  if (isLoading) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#0f172a", color: "#94a3b8" }}>
        Loading…
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthPage onLogin={login} onRegister={register} />;
  }

  return <MainPage />;
}

export default App;
