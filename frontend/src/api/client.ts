import type {
  Board,
  BoardDetailResponse,
  BoardStatus,
  Idea,
  IdeaLink,
  LinkType,
  PublicUser,
  Role,
  Vote,
} from '../types/api';

const API_BASE_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') || 'http://localhost:3000/api';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
    formData?: FormData;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let fetchBody: BodyInit | undefined;
  if (options.formData) {
    fetchBody = options.formData;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchBody = JSON.stringify(options.body);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: fetchBody,
  });

  if (res.status === 401 && options.token && unauthorizedHandler) {
    unauthorizedHandler();
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data?.error?.code ?? 'API_ERROR';
    const message = data?.error?.message ?? 'Error al comunicarse con el servidor';
    throw new ApiError(res.status, code, message);
  }

  return data as T;
}

export const api = {
  register(payload: { name: string; email: string; password: string; role: Role }) {
    return request<{ token: string; user: PublicUser }>('/auth/register', {
      method: 'POST',
      body: payload,
    });
  },
  login(payload: { email: string; password: string }) {
    return request<{ token: string; user: PublicUser }>('/auth/login', {
      method: 'POST',
      body: payload,
    });
  },
  me(token: string) {
    return request<{ user: PublicUser }>('/auth/me', { token });
  },
  listBoards(token: string) {
    return request<{ boards: Board[] }>('/boards', { token });
  },
  createBoard(
    token: string,
    payload: { title: string; description: string; closesAt: string },
  ) {
    return request<{ board: Board }>('/boards', {
      method: 'POST',
      token,
      body: payload,
    });
  },
  joinBoard(token: string, inviteCode: string) {
    return request<{ board: Board }>('/boards/join', {
      method: 'POST',
      token,
      body: { inviteCode },
    });
  },
  getBoardDetail(token: string, boardId: string) {
    return request<BoardDetailResponse>(`/boards/${boardId}`, { token });
  },
  updateBoardStatus(token: string, boardId: string, status: BoardStatus) {
    return request<{ board: Board }>(`/boards/${boardId}/status`, {
      method: 'PATCH',
      token,
      body: { status },
    });
  },
  grantCollaborator(token: string, boardId: string, email: string) {
    return request<{ collaborator: { userId: string; name: string; email: string } }>(
      `/boards/${boardId}/collaborators`,
      {
        method: 'POST',
        token,
        body: { email },
      },
    );
  },
  revokeCollaborator(token: string, boardId: string, userId: string) {
    return request<void>(`/boards/${boardId}/collaborators/${userId}`, {
      method: 'DELETE',
      token,
    });
  },
  createIdea(token: string, boardId: string, content: string, image?: File | null) {
    const formData = new FormData();
    formData.append('content', content);
    if (image) {
      formData.append('image', image);
    }
    return request<{ idea: Idea }>(`/boards/${boardId}/ideas`, {
      method: 'POST',
      token,
      formData,
    });
  },
  updateIdea(
    token: string,
    boardId: string,
    ideaId: string,
    payload: { content?: string; image?: File | null; removeImage?: boolean },
  ) {
    const formData = new FormData();
    if (payload.content !== undefined) {
      formData.append('content', payload.content);
    }
    if (payload.removeImage) {
      formData.append('removeImage', 'true');
    }
    if (payload.image) {
      formData.append('image', payload.image);
    }
    return request<{ idea: Idea }>(`/boards/${boardId}/ideas/${ideaId}`, {
      method: 'PATCH',
      token,
      formData,
    });
  },
  deleteIdea(token: string, boardId: string, ideaId: string) {
    return request<void>(`/boards/${boardId}/ideas/${ideaId}`, {
      method: 'DELETE',
      token,
    });
  },
  setIdeaFeatured(token: string, boardId: string, ideaId: string, isFeatured: boolean) {
    return request<{ idea: Idea }>(`/boards/${boardId}/ideas/${ideaId}/feature`, {
      method: 'PATCH',
      token,
      body: { isFeatured },
    });
  },
  createLink(
    token: string,
    boardId: string,
    payload: { sourceId: string; targetId: string; type: LinkType },
  ) {
    return request<{ link: IdeaLink }>(`/boards/${boardId}/links`, {
      method: 'POST',
      token,
      body: payload,
    });
  },
  deleteLink(token: string, boardId: string, linkId: string) {
    return request<void>(`/boards/${boardId}/links/${linkId}`, {
      method: 'DELETE',
      token,
    });
  },
  castVote(token: string, boardId: string, ideaId: string) {
    return request<{ vote: Vote }>(`/boards/${boardId}/ideas/${ideaId}/votes`, {
      method: 'POST',
      token,
    });
  },
  withdrawVote(token: string, boardId: string, ideaId: string) {
    return request<void>(`/boards/${boardId}/ideas/${ideaId}/votes`, {
      method: 'DELETE',
      token,
    });
  },
};
