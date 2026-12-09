import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import type { ExpertService } from '../services/expert.service';
import { AppError } from '../utils/errors';

const expertApplicationSchema = z.object({
  email: z.string().trim().email('Adresse email invalide.').max(254),
  professionalName: z
    .string()
    .trim()
    .min(2, 'Le nom professionnel doit contenir au moins 2 caractères.')
    .max(120),
  age: z.coerce
    .number({ invalid_type_error: 'Âge invalide.' })
    .int('Âge invalide.')
    .min(18, 'Vous devez avoir au moins 18 ans.')
    .max(100, 'Âge invalide.'),
  gender: z.enum(['Homme', 'Femme', 'Autre'], {
    errorMap: () => ({ message: 'Veuillez choisir votre genre.' }),
  }),
});

const roleSchema = z.object({
  role: z.enum(['client', 'pro']),
});

type UploadedFilesMap = Record<string, Express.Multer.File[] | undefined>;

async function removeUploadedFiles(filesMap: UploadedFilesMap | undefined) {
  if (!filesMap) return;
  const allFiles = Object.values(filesMap).flat().filter(Boolean) as Express.Multer.File[];
  await Promise.all(
    allFiles.map(async (file) => {
      try {
        await fs.unlink(file.path);
      } catch {
        // Ignore cleanup errors
      }
    })
  );
}

export function createExpertController(expertService: ExpertService, uploadsRoot: string) {
  async function submitApplication(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const filesMap = req.files as UploadedFilesMap | undefined;
    try {
      const parsed = expertApplicationSchema.safeParse(req.body);
      if (!parsed.success) {
        const msg = parsed.error.issues[0]?.message ?? 'Informations invalides.';
        throw new AppError(400, msg);
      }

      const profilePhoto = filesMap?.profilePhoto?.[0];
      const cniRecto = filesMap?.cniRecto?.[0];
      const cniVerso = filesMap?.cniVerso?.[0];
      const neighborhoodProof = filesMap?.neighborhoodProof?.[0];
      const professionalDoc = filesMap?.professionalDoc?.[0];
      const portfolioPhotos = filesMap?.portfolioPhotos ?? [];

      if (
        !profilePhoto ||
        !cniRecto ||
        !cniVerso ||
        !neighborhoodProof ||
        !professionalDoc ||
        portfolioPhotos.length !== 3
      ) {
        throw new AppError(
          400,
          'Tous les documents et les 3 photos de réalisations sont obligatoires.'
        );
      }

      const userId = res.locals.userId as number;
      const result = expertService.submitApplication(userId, {
        email: parsed.data.email,
        professionalName: parsed.data.professionalName,
        age: parsed.data.age,
        gender: parsed.data.gender,
        files: {
          profilePhotoPath: path.basename(profilePhoto.filename),
          cniRectoPath: path.basename(cniRecto.filename),
          cniVersoPath: path.basename(cniVerso.filename),
          neighborhoodProofPath: path.basename(neighborhoodProof.filename),
          professionalDocPath: path.basename(professionalDoc.filename),
          portfolioPhoto1Path: path.basename(portfolioPhotos[0].filename),
          portfolioPhoto2Path: path.basename(portfolioPhotos[1].filename),
          portfolioPhoto3Path: path.basename(portfolioPhotos[2].filename),
        },
      });

      res.status(200).json({
        success: true,
        message: 'Votre profil expert a été enregistré et est en attente de validation.',
        user: result.user,
        application: result.application,
      });
    } catch (error) {
      await removeUploadedFiles(filesMap);
      next(error);
    }
  }

  function getApplication(_req: Request, res: Response, next: NextFunction): void {
    try {
      const userId = res.locals.userId as number;
      const result = expertService.getApplication(userId);
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  }

  function setRole(req: Request, res: Response, next: NextFunction): void {
    try {
      const parsed = roleSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, 'Rôle invalide.');
      }
      const userId = res.locals.userId as number;
      const result = expertService.setRole(userId, parsed.data.role);
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  }

  async function cancelApplication(
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const userId = res.locals.userId as number;
      const result = expertService.cancelApplication(userId);
      try {
        await fs.rm(path.resolve(uploadsRoot, String(userId)), {
          recursive: true,
          force: true,
        });
      } catch {
        // The account state is already cancelled; stale uploads can be cleaned separately.
      }
      res.status(200).json({ success: true, ...result, application: null });
    } catch (error) {
      next(error);
    }
  }

  async function getFile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = res.locals.userId as number;
      const rawName = String(req.params.filename ?? '');
      const safeName = path.basename(rawName);
      if (!safeName || safeName !== rawName || safeName.includes('..')) {
        throw new AppError(400, 'Nom de fichier invalide.');
      }

      const filePath = path.resolve(uploadsRoot, String(userId), safeName);
      const userDir = path.resolve(uploadsRoot, String(userId));
      if (!filePath.startsWith(userDir + path.sep)) {
        throw new AppError(403, 'Accès refusé.');
      }

      await fs.access(filePath);
      res.sendFile(filePath);
    } catch (error) {
      if (error instanceof AppError) {
        next(error);
        return;
      }
      next(new AppError(404, 'Fichier introuvable.'));
    }
  }

  return { submitApplication, getApplication, setRole, cancelApplication, getFile };
}
