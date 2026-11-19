import type { Request, Response } from 'express';
import { z } from 'zod';
import { UnauthorizedError, ValidationError } from '../domain/errors.js';
import type { Idea } from '../domain/types.js';
import type { IdeaService } from '../services/ideaService.js';

const boardIdSchema = z.object({
  boardId: z.string().uuid(),
});

const ideaParamsSchema = z.object({
  boardId: z.string().uuid(),
  ideaId: z.string().uuid(),
});

const createIdeaSchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

const updateIdeaSchema = z.object({
  content: z.string().trim().min(1).max(2000).optional(),
  removeImage: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .optional(),
});

const featureSchema = z.object({
  isFeatured: z.boolean(),
});

function serializeIdea(idea: Idea) {
  return {
    id: idea.id,
    boardId: idea.boardId,
    authorId: idea.authorId,
    content: idea.content,
    imageUrl: idea.imageUrl,
    isFeatured: idea.isFeatured,
    createdAt: idea.createdAt.toISOString(),
    updatedAt: idea.updatedAt.toISOString(),
  };
}

export class IdeaController {
  constructor(private readonly ideaService: IdeaService) {}

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const { boardId } = boardIdSchema.parse(req.params);
    const { content } = createIdeaSchema.parse(req.body);
    const idea = await this.ideaService.createIdea(req.user, boardId, {
      content,
      file: req.file,
    });
    res.status(201).json({ idea: serializeIdea(idea) });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const { boardId, ideaId } = ideaParamsSchema.parse(req.params);
    const parsed = updateIdeaSchema.parse(req.body);

    if (
      parsed.content === undefined &&
      parsed.removeImage === undefined &&
      !req.file
    ) {
      throw new ValidationError('At least one field to update must be provided');
    }

    const idea = await this.ideaService.updateIdea(req.user, boardId, ideaId, {
      content: parsed.content,
      removeImage: parsed.removeImage,
      file: req.file,
    });
    res.status(200).json({ idea: serializeIdea(idea) });
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const { boardId, ideaId } = ideaParamsSchema.parse(req.params);
    await this.ideaService.deleteIdea(req.user, boardId, ideaId);
    res.status(204).send();
  };

  feature = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const { boardId, ideaId } = ideaParamsSchema.parse(req.params);
    const { isFeatured } = featureSchema.parse(req.body);
    const idea = await this.ideaService.setFeatured(
      req.user,
      boardId,
      ideaId,
      isFeatured,
    );
    res.status(200).json({ idea: serializeIdea(idea) });
  };
}
