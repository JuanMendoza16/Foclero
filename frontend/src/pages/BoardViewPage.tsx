import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { BoardDetailResponse, BoardStatus, LinkType } from '../types/api';

interface BoardViewPageProps {
  boardId: string;
  onBack: () => void;
}

export function BoardViewPage({ boardId, onBack }: BoardViewPageProps) {
  const { user, token } = useAuth();
  const [detail, setDetail] = useState<BoardDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Idea creation
  const [content, setContent] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);

  // Link creation
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [linkType, setLinkType] = useState<LinkType>('APOYA');

  // Co-docente collaborator invitation (DEC-08)
  const [collabEmail, setCollabEmail] = useState('');
  const [collabNotice, setCollabNotice] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.getBoardDetail(token, boardId);
      setDetail(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo cargar la pizarra');
    } finally {
      setLoading(false);
    }
  }, [token, boardId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading) {
    return (
      <main className="container">
        <p>Cargando pizarra...</p>
      </main>
    );
  }

  if (!detail) {
    return (
      <main className="container">
        {error && (
          <div role="alert" className="alert-error">
            {error}
          </div>
        )}
        <button type="button" className="secondary" onClick={onBack}>
          Volver
        </button>
      </main>
    );
  }

  const { board, ideas, links, votes } = detail;
  const isExpired = Date.now() >= new Date(board.closesAt).getTime();
  const canEditIdeas = board.status === 'ABIERTA' && !isExpired;
  const myIdeasCount = ideas.filter((i) => i.authorId === user?.id).length;
  const myVotes = votes.filter((v) => v.userId === user?.id);
  const myVotedIdeaIds = new Set(myVotes.map((v) => v.ideaId));

  async function handleStatusTransition(nextStatus: BoardStatus) {
    if (!token) return;
    setError(null);
    try {
      await api.updateBoardStatus(token, boardId, nextStatus);
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al cambiar el estado');
    }
  }

  async function handleCreateIdea(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError(null);
    try {
      await api.createIdea(token, boardId, content, imageFile);
      setContent('');
      setImageFile(null);
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al publicar la idea');
    }
  }

  async function handleDeleteIdea(ideaId: string) {
    if (!token) return;
    setError(null);
    try {
      await api.deleteIdea(token, boardId, ideaId);
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al eliminar la idea');
    }
  }

  async function handleToggleFeature(ideaId: string, current: boolean) {
    if (!token) return;
    setError(null);
    try {
      await api.setIdeaFeatured(token, boardId, ideaId, !current);
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al destacar la idea');
    }
  }

  async function handleCreateLink(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError(null);
    try {
      await api.createLink(token, boardId, { sourceId, targetId, type: linkType });
      setSourceId('');
      setTargetId('');
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al crear el vínculo');
    }
  }

  async function handleDeleteLink(linkId: string) {
    if (!token) return;
    setError(null);
    try {
      await api.deleteLink(token, boardId, linkId);
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al eliminar el vínculo');
    }
  }

  async function handleVoteToggle(ideaId: string) {
    if (!token) return;
    setError(null);
    try {
      if (myVotedIdeaIds.has(ideaId)) {
        await api.withdrawVote(token, boardId, ideaId);
      } else {
        await api.castVote(token, boardId, ideaId);
      }
      await loadDetail();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al procesar el voto');
    }
  }

  async function handleGrantCollaborator(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setCollabNotice(null);
    try {
      const res = await api.grantCollaborator(token, boardId, collabEmail);
      setCollabEmail('');
      setCollabNotice(`Acceso otorgado a ${res.collaborator.name} (${res.collaborator.email}).`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo otorgar acceso al docente');
    }
  }

  const ideaMap = new Map(ideas.map((i) => [i.id, i]));

  return (
    <main className="container">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: '1rem' }}>
        <button type="button" className="secondary" onClick={onBack}>
          ← Volver a pizarras
        </button>
        <div className="row">
          <span className="badge badge-abierta">{board.status}</span>
          {user?.role === 'DOCENTE' && board.status === 'ABIERTA' && (
            <button type="button" onClick={() => handleStatusTransition('VOTACIÓN')}>
              Pasar a VOTACIÓN
            </button>
          )}
          {user?.role === 'DOCENTE' && board.status === 'VOTACIÓN' && (
            <button type="button" onClick={() => handleStatusTransition('CERRADA')}>
              Cerrar pizarra
            </button>
          )}
        </div>
      </div>

      <section className="card" style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ marginTop: 0 }}>{board.title}</h1>
        {board.description && <p>{board.description}</p>}
        <p className="hint">
          Código de invitación: <strong>{board.inviteCode}</strong> · Cierra:{' '}
          {new Date(board.closesAt).toLocaleString()}
          {isExpired ? ' (Plazo vencido)' : ''}
        </p>
        {user?.role === 'ESTUDIANTE' && board.status === 'VOTACIÓN' && (
          <p>
            <strong>Votos activos usados:</strong> {myVotes.length} / 3
          </p>
        )}
        {user?.role === 'DOCENTE' && user.id === board.ownerId && (
          <form onSubmit={handleGrantCollaborator} className="row" style={{ marginTop: '0.75rem' }}>
            <label htmlFor="collab-email" style={{ width: '100%', fontWeight: 600 }}>
              Autorizar a otro docente colaborador
            </label>
            <input
              id="collab-email"
              type="email"
              required
              placeholder="docente@institucion.edu"
              value={collabEmail}
              onChange={(e) => setCollabEmail(e.target.value)}
              style={{ maxWidth: 280 }}
            />
            <button type="submit" className="secondary">
              Otorgar acceso
            </button>
            {collabNotice && <span className="hint">{collabNotice}</span>}
          </form>
        )}
      </section>

      {error && (
        <div role="alert" className="alert-error">
          {error}
        </div>
      )}

      {canEditIdeas && (
        <section className="card" style={{ marginBottom: '1.25rem' }}>
          <h2>Nueva idea ({myIdeasCount} / 5 usadas)</h2>
          <form onSubmit={handleCreateIdea}>
            <div className="field">
              <label htmlFor="idea-content">Contenido</label>
              <textarea
                id="idea-content"
                rows={3}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="idea-image">Imagen adjunta opcional (máx. 1, PNG/JPEG/WEBP ≤ 2 MB)</label>
              <input
                id="idea-image"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <button type="submit" disabled={myIdeasCount >= 5}>
              Publicar idea
            </button>
          </form>
        </section>
      )}

      <section style={{ marginBottom: '1.5rem' }}>
        <h2>Ideas ({ideas.length})</h2>
        <div className="grid-2">
          {ideas.map((idea) => {
            const ideaVotes = votes.filter((v) => v.ideaId === idea.id).length;
            const isOwn = idea.authorId === user?.id;
            const canDelete = canEditIdeas && (user?.role === 'DOCENTE' || isOwn);
            const hasVoted = myVotedIdeaIds.has(idea.id);

            return (
              <article key={idea.id} className="card">
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  {idea.isFeatured && <span className="badge badge-featured">Destacada</span>}
                  <span className="hint">Votos: {ideaVotes}</span>
                </div>
                <p>{idea.content}</p>
                {idea.imageUrl && (
                  <img src={idea.imageUrl} alt="Adjunto de la idea" className="idea-image" />
                )}
                <div className="row" style={{ marginTop: '0.75rem' }}>
                  {user?.role === 'DOCENTE' && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => handleToggleFeature(idea.id, idea.isFeatured)}
                    >
                      {idea.isFeatured ? 'Quitar destaque' : 'Destacar'}
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      className="danger"
                      onClick={() => handleDeleteIdea(idea.id)}
                    >
                      Eliminar
                    </button>
                  )}
                  {user?.role === 'ESTUDIANTE' && board.status === 'VOTACIÓN' && (
                    <button
                      type="button"
                      className={hasVoted ? 'secondary' : undefined}
                      disabled={isOwn || (!hasVoted && myVotes.length >= 3)}
                      onClick={() => handleVoteToggle(idea.id)}
                    >
                      {isOwn ? 'Idea propia' : hasVoted ? 'Retirar voto' : 'Votar'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="card">
        <h2>Vínculos semánticos ({links.length})</h2>
        {canEditIdeas && ideas.length >= 2 && (
          <form onSubmit={handleCreateLink} className="row" style={{ marginBottom: '1rem' }}>
            <select
              aria-label="Idea origen"
              required
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              style={{ flex: 1, minWidth: 160 }}
            >
              <option value="">Idea origen...</option>
              {ideas.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.content.slice(0, 40)}
                </option>
              ))}
            </select>
            <select
              aria-label="Tipo de vínculo"
              value={linkType}
              onChange={(e) => setLinkType(e.target.value as LinkType)}
              style={{ width: 160 }}
            >
              <option value="APOYA">APOYA</option>
              <option value="CONTRADICE">CONTRADICE</option>
              <option value="DEPENDE_DE">DEPENDE_DE</option>
            </select>
            <select
              aria-label="Idea destino"
              required
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              style={{ flex: 1, minWidth: 160 }}
            >
              <option value="">Idea destino...</option>
              {ideas.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.content.slice(0, 40)}
                </option>
              ))}
            </select>
            <button type="submit">Vincular</button>
          </form>
        )}

        {links.length === 0 ? (
          <p className="hint">Todavía no hay vínculos entre ideas.</p>
        ) : (
          <ul>
            {links.map((link) => (
              <li key={link.id} style={{ marginBottom: '0.5rem' }}>
                <strong>{ideaMap.get(link.sourceId)?.content.slice(0, 35) ?? link.sourceId}</strong>{' '}
                — <code>{link.type}</code> →{' '}
                <strong>{ideaMap.get(link.targetId)?.content.slice(0, 35) ?? link.targetId}</strong>
                {canEditIdeas && (
                  <button
                    type="button"
                    className="secondary"
                    style={{ marginLeft: '0.5rem', padding: '0.2rem 0.5rem' }}
                    onClick={() => handleDeleteLink(link.id)}
                  >
                    Quitar
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
