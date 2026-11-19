import { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { BoardViewPage } from './pages/BoardViewPage';
import { DashboardPage } from './pages/DashboardPage';

function AppShell() {
  const { user, loading, logout } = useAuth();
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null);

  if (loading) {
    return (
      <main className="container">
        <p>Cargando sesión...</p>
      </main>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <>
      <header className="topbar">
        <p className="brand">Foclero</p>
        <div className="row">
          <span>
            {user.name} ({user.role})
          </span>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setSelectedBoardId(null);
              logout();
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </header>

      {selectedBoardId ? (
        <BoardViewPage
          boardId={selectedBoardId}
          onBack={() => setSelectedBoardId(null)}
        />
      ) : (
        <DashboardPage onSelectBoard={(id) => setSelectedBoardId(id)} />
      )}
    </>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
