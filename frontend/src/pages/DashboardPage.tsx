import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { Board } from '../types/api';

interface DashboardPageProps {
  onSelectBoard: (boardId: string) => void;
}

function statusBadgeClass(status: Board['status']): string {
  if (status === 'ABIERTA') return 'badge badge-abierta';
  if (status === 'VOTACIÓN') return 'badge badge-votacion';
  return 'badge badge-cerrada';
}

export function DashboardPage({ onSelectBoard }: DashboardPageProps) {
  const { user, token } = useAuth();
  const [boards, setBoards] = useState<Board[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // DOCENTE create board form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [closesAt, setClosesAt] = useState('');

  // ESTUDIANTE join form
  const [inviteCode, setInviteCode] = useState('');

  const loadBoards = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.listBoards(token);
      setBoards(res.boards);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudieron cargar las pizarras');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadBoards();
  }, [loadBoards]);

  async function handleCreateBoard(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError(null);
    try {
      const isoClosesAt = new Date(closesAt).toISOString();
      const res = await api.createBoard(token, {
        title,
        description,
        closesAt: isoClosesAt,
      });
      setBoards((prev) => [res.board, ...prev]);
      setTitle('');
      setDescription('');
      setClosesAt('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al crear la pizarra');
    }
  }

  async function handleJoinBoard(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError(null);
    try {
      const res = await api.joinBoard(token, inviteCode);
      setInviteCode('');
      onSelectBoard(res.board.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al unirse a la pizarra');
    }
  }

  return (
    <main className="container">
      <h1>Mis Pizarras</h1>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      {user?.role === 'DOCENTE' && (
        <section className="card" style={{ marginBottom: '1.5rem' }}>
          <h2>Crear nueva pizarra</h2>
          <form onSubmit={handleCreateBoard}>
            <div className="field">
              <label htmlFor="board-title">Título</label>
              <input
                id="board-title"
                required
                minLength={2}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="board-desc">Descripción</label>
              <textarea
                id="board-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="board-closes">Fecha y hora de cierre</label>
              <input
                id="board-closes"
                type="datetime-local"
                required
                value={closesAt}
                onChange={(e) => setClosesAt(e.target.value)}
              />
            </div>
            <button type="submit">Crear pizarra</button>
          </form>
        </section>
      )}

      {user?.role === 'ESTUDIANTE' && (
        <section className="card" style={{ marginBottom: '1.5rem' }}>
          <h2>Unirse con código de invitación</h2>
          <form onSubmit={handleJoinBoard} className="row">
            <label htmlFor="invite-code" style={{ width: '100%', fontWeight: 600 }}>
              Código de invitación
            </label>
            <input
              id="invite-code"
              required
              placeholder="Ej. A1B2C3D4"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              style={{ maxWidth: 260 }}
            />
            <button type="submit">Unirse</button>
          </form>
        </section>
      )}

      {loading ? (
        <p>Cargando pizarras...</p>
      ) : boards.length === 0 ? (
        <p>Aún no tienes pizarras disponibles.</p>
      ) : (
        <div className="grid-2">
          {boards.map((board) => (
            <article key={board.id} className="card">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <h3 style={{ margin: 0 }}>{board.title}</h3>
                <span className={statusBadgeClass(board.status)}>{board.status}</span>
              </div>
              {board.description && <p>{board.description}</p>}
              <p className="hint">
                Código: <strong>{board.inviteCode}</strong> · Cierra:{' '}
                {new Date(board.closesAt).toLocaleString()}
              </p>
              <button type="button" onClick={() => onSelectBoard(board.id)}>
                Abrir pizarra
              </button>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
