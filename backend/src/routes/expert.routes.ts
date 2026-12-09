import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createExpertController } from '../controllers/expert.controller';
import { requireAuth } from '../middlewares/auth';
import type { ExpertService } from '../services/expert.service';
import { AppError } from '../utils/errors';

const IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const DOC_MIME_TYPES = new Set([...IMAGE_MIME_TYPES, 'application/pdf']);
const DOCUMENT_FIELDS = new Set(['neighborhoodProof', 'professionalDoc']);

function extensionFromFile(file: Express.Multer.File): string {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (/^\.(jpe?g|png|webp|heic|heif|pdf)$/.test(ext)) {
    return ext;
  }
  if (file.mimetype === 'application/pdf') return '.pdf';
  if (file.mimetype === 'image/png') return '.png';
  if (file.mimetype === 'image/webp') return '.webp';
  return '.jpg';
}

export function createExpertRouter(
  expertService: ExpertService,
  jwtSecret: string,
  uploadsRoot: string
): Router {
  const router = Router();
  const controller = createExpertController(expertService, uploadsRoot);
  const authMiddleware = requireAuth(jwtSecret);

  const storage = multer.diskStorage({
    destination: (req, _file, cb) => {
      try {
        const userId = (req as typeof req & { userId?: number }).userId ?? req.res?.locals.userId;
        if (!userId) {
          cb(new AppError(401, 'Session invalide.'), '');
          return;
        }
        const dir = path.resolve(uploadsRoot, String(userId));
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
      } catch (err) {
        cb(err instanceof Error ? err : new Error('Storage error'), '');
      }
    },
    filename: (_req, file, cb) => {
      const ext = extensionFromFile(file);
      const unique = `${file.fieldname}-${Date.now()}-${crypto.randomUUID()}${ext}`;
      cb(null, unique);
    },
  });

  const upload = multer({
    storage,
    limits: {
      fileSize: 10 * 1024 * 1024, // 10 MB par fichier
      files: 8,
    },
    fileFilter: (_req, file, cb) => {
      const allowed = DOCUMENT_FIELDS.has(file.fieldname)
        ? DOC_MIME_TYPES
        : IMAGE_MIME_TYPES;
      if (!allowed.has(file.mimetype.toLowerCase())) {
        cb(
          new AppError(
            400,
            DOCUMENT_FIELDS.has(file.fieldname)
              ? 'Format non supporté. Utilisez une image (JPG, PNG) ou un PDF.'
              : 'Format image non supporté (JPG, PNG, WEBP uniquement).'
          )
        );
        return;
      }
      cb(null, true);
    },
  });

  const uploadFields = upload.fields([
    { name: 'profilePhoto', maxCount: 1 },
    { name: 'cniRecto', maxCount: 1 },
    { name: 'cniVerso', maxCount: 1 },
    { name: 'neighborhoodProof', maxCount: 1 },
    { name: 'professionalDoc', maxCount: 1 },
    { name: 'portfolioPhotos', maxCount: 3 },
  ]);

  router.use(authMiddleware);

  router.get('/application', controller.getApplication);
  router.post('/application/cancel', controller.cancelApplication);
  router.post('/role', controller.setRole);
  router.get('/files/:filename', controller.getFile);
  router.post(
    '/application',
    (req, res, next) => {
      uploadFields(req, res, (err) => {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            next(new AppError(400, 'Chaque fichier doit faire moins de 10 Mo.'));
            return;
          }
          next(new AppError(400, 'Erreur lors du chargement des fichiers.'));
          return;
        }
        next(err);
      });
    },
    controller.submitApplication
  );

  return router;
}
