import type { Request, Response } from 'express';
import { z } from 'zod';
import { UnauthorizedError } from '../domain/errors.js';
import type { IdeaLink } from '../domain/types.js';
import type { LinkService } from '../services/linkService.js';

const boardIdSchema = z.object({
  boardId: z.string().uuid(),
});

const linkParamsSchema = z.object({
  boardId: z.string().uuid(),
  linkId: z.string().uuid(),
});

const createLinkSchema = z.object({
  sourceId: z.string().uuid(),
  targetId: z.string().uuid(),
  type: z.enum(['APOYA', 'CONTRADICE', 'DEPENDE_DE']),
});

function serializeLink(link: IdeaLink) {
  return {
    id: link.id,
    boardId: link.boardId,
    sourceId: link.sourceId,
    targetId: link.targetId,
    type: link.type,
    createdBy: link.createdBy,
    createdAt: link.createdAt.toISOString(),
  };
}

export class LinkController {
  constructor(private readonly linkService: LinkService) {}

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const { boardId } = boardIdSchema.parse(req.params);
    const data = createLinkSchema.parse(req.body);
    const link = await this.linkService.createLink(req.user, boardId, data);
    res.status(201).json({ link: serializeLink(link) });
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new UnauthorizedError();
    }
    const { boardId, linkId } = linkParamsSchema.parse(req.params);
    await this.linkService.deleteLink(req.user, boardId, linkId);
    res.status(204).send();
  };
}
