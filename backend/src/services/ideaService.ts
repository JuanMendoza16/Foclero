import { assertBoardEditable } from '../domain/boardStatus.js';
import type { Clock } from '../domain/clock.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../domain/errors.js';
import {
  validateImageFile,
  type UploadedFileInput,
} from '../domain/imageValidation.js';
import type { Idea, ImageStorage } from '../domain/types.js';
import type { AuthenticatedUser } from '../middlewares/auth.js';
import type { IdeaRepository } from '../repositories/ideaRepository.js';
import type { BoardService } from './boardService.js';

export const MAX_IDEAS_PER_PARTICIPANT = 5; // RN-08

export class IdeaService {
  constructor(
    private readonly ideaRepo: IdeaRepository,
    private readonly boardService: BoardService,
    private readonly clock: Clock,
    private readonly imageStorage: ImageStorage,
  ) {}

  async createIdea(
    actor: AuthenticatedUser,
    boardId: string,
    input: { content: string; file?: UploadedFileInput },
  ): Promise<Idea> {
    const board = await this.boardService.assertCanAccessBoard(actor, boardId);
    assertBoardEditable(board, this.clock);

    const existingCount = await this.ideaRepo.countByBoardAndAuthor(boardId, actor.id);
    if (existingCount >= MAX_IDEAS_PER_PARTICIPANT) {
      throw new ConflictError(
        `Maximum of ${MAX_IDEAS_PER_PARTICIPANT} active ideas per participant per board reached`,
      );
    }

    let imageUrl: string | null = null;
    let imageStoragePath: string | null = null;

    if (input.file) {
      const mimeType = validateImageFile(input.file);
      const uploaded = await this.imageStorage.upload({
        buffer: input.file.buffer,
        mimeType,
        originalName: input.file.originalname,
      });
      imageUrl = uploaded.url;
      imageStoragePath = uploaded.storagePath;
    }

    try {
      return await this.ideaRepo.createWithLimitCheck(
        {
          boardId,
          authorId: actor.id,
          content: input.content.trim(),
          imageUrl,
          imageStoragePath,
        },
        MAX_IDEAS_PER_PARTICIPANT,
      );
    } catch (err) {
      if (imageStoragePath) {
        try {
          await this.imageStorage.delete(imageStoragePath);
        } catch (cleanupErr) {
          console.error('Failed to clean up orphaned image:', cleanupErr);
        }
      }
      throw err;
    }
  }

  async updateIdea(
    actor: AuthenticatedUser,
    boardId: string,
    ideaId: string,
    input: { content?: string; file?: UploadedFileInput; removeImage?: boolean },
  ): Promise<Idea> {
    const board = await this.boardService.assertCanAccessBoard(actor, boardId);
    assertBoardEditable(board, this.clock);

    const idea = await this.ideaRepo.findById(ideaId);
    if (!idea || idea.boardId !== boardId) {
      throw new NotFoundError('Idea not found');
    }

    if (actor.role === 'ESTUDIANTE' && idea.authorId !== actor.id) {
      throw new ForbiddenError('ESTUDIANTE can only edit their own ideas');
    }

    let newImageUrl: string | null | undefined;
    let newStoragePath: string | null | undefined;
    const oldStoragePath = idea.imageStoragePath;

    if (input.file) {
      const mimeType = validateImageFile(input.file);
      const uploaded = await this.imageStorage.upload({
        buffer: input.file.buffer,
        mimeType,
        originalName: input.file.originalname,
      });
      newImageUrl = uploaded.url;
      newStoragePath = uploaded.storagePath;
    } else if (input.removeImage) {
      newImageUrl = null;
      newStoragePath = null;
    }

    let updated: Idea | null;
    try {
      updated = await this.ideaRepo.update(ideaId, {
        content: input.content !== undefined ? input.content.trim() : undefined,
        imageUrl: newImageUrl,
        imageStoragePath: newStoragePath,
        updatedAt: this.clock.now(),
      });
    } catch (err) {
      if (newStoragePath) {
        try {
          await this.imageStorage.delete(newStoragePath);
        } catch (cleanupErr) {
          console.error('Failed to clean up orphaned replacement image:', cleanupErr);
        }
      }
      throw err;
    }

    if (!updated) {
      if (newStoragePath) {
        await this.imageStorage.delete(newStoragePath);
      }
      throw new NotFoundError('Idea not found');
    }

    if (oldStoragePath && (newStoragePath !== undefined)) {
      await this.imageStorage.delete(oldStoragePath);
    }

    return updated;
  }

  async deleteIdea(
    actor: AuthenticatedUser,
    boardId: string,
    ideaId: string,
  ): Promise<void> {
    const board = await this.boardService.assertCanAccessBoard(actor, boardId);
    assertBoardEditable(board, this.clock);

    const idea = await this.ideaRepo.findById(ideaId);
    if (!idea || idea.boardId !== boardId) {
      throw new NotFoundError('Idea not found');
    }

    if (actor.role === 'ESTUDIANTE' && idea.authorId !== actor.id) {
      throw new ForbiddenError('ESTUDIANTE can only delete their own ideas');
    }

    const deleted = await this.ideaRepo.delete(ideaId);
    if (!deleted) {
      throw new NotFoundError('Idea not found');
    }

    if (idea.imageStoragePath) {
      await this.imageStorage.delete(idea.imageStoragePath);
    }
  }

  async setFeatured(
    actor: AuthenticatedUser,
    boardId: string,
    ideaId: string,
    isFeatured: boolean,
  ): Promise<Idea> {
    if (actor.role !== 'DOCENTE') {
      throw new ForbiddenError('Only DOCENTE can feature ideas');
    }

    await this.boardService.assertCanAccessBoard(actor, boardId);
    const idea = await this.ideaRepo.findById(ideaId);
    if (!idea || idea.boardId !== boardId) {
      throw new NotFoundError('Idea not found');
    }

    const updated = await this.ideaRepo.setFeatured(ideaId, isFeatured, this.clock.now());
    if (!updated) {
      throw new NotFoundError('Idea not found');
    }
    return updated;
  }
}
