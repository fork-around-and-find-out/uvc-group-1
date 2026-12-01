import type { Request, Response } from 'express';

export const sendError = (_req: Request, res: Response, status: number, message: string): void => {
  res.status(status).json({ error: message });
};
