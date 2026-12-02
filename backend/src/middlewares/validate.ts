import type { NextFunction, Request, Response } from 'express';
import type { ZodSchema } from 'zod';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const firstMessage = parsed.error.issues[0]?.message ?? 'Données invalides.';
      res.status(400).json({
        success: false,
        message: firstMessage,
      });
      return;
    }
    req.body = parsed.data;
    next();
  };
}
