export type Role = 'DOCENTE' | 'ESTUDIANTE';

export type BoardStatus = 'ABIERTA' | 'VOTACIÓN' | 'CERRADA';

export type LinkType = 'APOYA' | 'CONTRADICE' | 'DEPENDE_DE';

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
}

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
  closesAt: Date;
  ownerId: string;
  createdAt: Date;
}

export interface Idea {
  id: string;
  boardId: string;
  authorId: string;
  content: string;
  imageUrl: string | null;
  imageStoragePath: string | null;
  isFeatured: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IdeaLink {
  id: string;
  boardId: string;
  sourceId: string;
  targetId: string;
  type: LinkType;
  createdBy: string;
  createdAt: Date;
}

export interface Vote {
  id: string;
  boardId: string;
  ideaId: string;
  userId: string;
  createdAt: Date;
}

export interface UploadedImage {
  url: string;
  storagePath: string;
}

export interface ImageStorage {
  upload(params: {
    buffer: Buffer;
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    originalName: string;
  }): Promise<UploadedImage>;
  delete(storagePath: string): Promise<void>;
}
