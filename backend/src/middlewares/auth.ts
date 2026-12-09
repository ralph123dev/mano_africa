import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AppError } from '../utils/errors';

export function requireAuth(jwtSecret: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authorization = req.header('Authorization');
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : '';

    try {
      const payload = jwt.verify(token, jwtSecret);
      const userId = typeof payload === 'object' && payload.sub ? Number(payload.sub) : NaN;
      if (!Number.isSafeInteger(userId) || userId < 1) {
        throw new Error('Invalid subject');
      }
      res.locals.userId = userId;
      (req as Request & { userId?: number }).userId = userId;
      next();
    } catch {
      next(new AppError(401, 'Session invalide. Veuillez vous reconnecter.'));
    }
  };
}
