export type Role = 'DOCENTE' | 'ESTUDIANTE';
export type BoardStatus = 'ABIERTA' | 'VOTACIÓN' | 'CERRADA';
export type LinkType = 'APOYA' | 'CONTRADICE' | 'DEPENDE_DE';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface Board {
  id: string;
  title: string;
  description: string;
  inviteCode: string;
  status: BoardStatus;
  closesAt: string;
  ownerId: string;
  createdAt: string;
}

export interface Idea {
  id: string;
  boardId: string;
  authorId: string;
  content: string;
  imageUrl: string | null;
  isFeatured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IdeaLink {
  id: string;
  boardId: string;
  sourceId: string;
  targetId: string;
  type: LinkType;
  createdBy: string;
  createdAt: string;
}

export interface Vote {
  id: string;
  boardId: string;
  ideaId: string;
  userId: string;
  createdAt: string;
}

export interface BoardDetailResponse {
  board: Board;
  ideas: Idea[];
  links: IdeaLink[];
  votes: Vote[];
}
