import type { DatabaseInstance } from '../db/database';
import { AppError } from '../utils/errors';

export type ExpertStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type UserRole = 'client' | 'pro';
export type ExpertGender = 'Homme' | 'Femme' | 'Autre';

interface UserRow {
  id: number;
  phone: string;
  created_at: number;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  city: string | null;
  district: string | null;
  language: string | null;
  role: string | null;
  expert_status: string | null;
  profile_photo_path: string | null;
}

interface ExpertApplicationRow {
  id: number;
  user_id: number;
  email: string;
  professional_name: string;
  age: number;
  gender: string;
  profile_photo_path: string;
  cni_recto_path: string;
  cni_verso_path: string;
  neighborhood_proof_path: string;
  professional_doc_path: string;
  portfolio_photo_1_path: string;
  portfolio_photo_2_path: string;
  portfolio_photo_3_path: string;
  status: string;
  created_at: number;
  updated_at: number;
}

export interface SubmitExpertApplicationInput {
  email: string;
  professionalName: string;
  age: number;
  gender: ExpertGender;
  files: {
    profilePhotoPath: string;
    cniRectoPath: string;
    cniVersoPath: string;
    neighborhoodProofPath: string;
    professionalDocPath: string;
    portfolioPhoto1Path: string;
    portfolioPhoto2Path: string;
    portfolioPhoto3Path: string;
  };
}

export interface SerializedExpertApplication {
  id: number;
  email: string;
  professionalName: string;
  age: number;
  gender: string;
  status: ExpertStatus;
  profilePhotoFile: string;
  createdAt: number;
  updatedAt: number;
}

function serializeUser(user: UserRow) {
  return {
    id: user.id,
    phone: user.phone,
    createdAt: user.created_at,
    email: user.email ?? null,
    firstName: user.first_name ?? null,
    lastName: user.last_name ?? null,
    city: user.city ?? null,
    district: user.district ?? null,
    language: user.language ?? 'fr',
    role: (user.role as UserRole) || 'client',
    expertStatus: (user.expert_status as ExpertStatus) || 'none',
    profilePhotoFile: user.profile_photo_path ?? null,
  };
}

function serializeApplication(row: ExpertApplicationRow): SerializedExpertApplication {
  return {
    id: row.id,
    email: row.email,
    professionalName: row.professional_name,
    age: row.age,
    gender: row.gender,
    status: (row.status as ExpertStatus) || 'pending',
    profilePhotoFile: row.profile_photo_path,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createExpertService({
  db,
  now = () => Date.now(),
}: {
  db: DatabaseInstance;
  now?: () => number;
}) {
  const findUserByIdStmt = db.prepare<[number], UserRow>('SELECT * FROM users WHERE id = ?');
  const findUserByEmailStmt = db.prepare<[string], UserRow>(
    'SELECT * FROM users WHERE email = ? COLLATE NOCASE'
  );
  const findApplicationByUserIdStmt = db.prepare<[number], ExpertApplicationRow>(
    'SELECT * FROM expert_applications WHERE user_id = ?'
  );

  const updateUserForExpertStmt = db.prepare<[string, string, number]>(`
    UPDATE users
    SET email = ?, role = 'pro', expert_status = 'pending', profile_photo_path = ?
    WHERE id = ?
  `);

  const updateUserRoleStmt = db.prepare<[string, number]>(`
    UPDATE users SET role = ? WHERE id = ?
  `);

  const deleteApplicationStmt = db.prepare<[number]>(
    'DELETE FROM expert_applications WHERE user_id = ?'
  );

  const resetUserAfterApplicationCancelStmt = db.prepare<[number]>(`
    UPDATE users
    SET role = 'client', expert_status = 'none', profile_photo_path = NULL
    WHERE id = ?
  `);

  const upsertApplicationStmt = db.prepare<[
    number,
    string,
    string,
    number,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    number,
    number,
  ]>(`
    INSERT INTO expert_applications (
      user_id, email, professional_name, age, gender,
      profile_photo_path, cni_recto_path, cni_verso_path,
      neighborhood_proof_path, professional_doc_path,
      portfolio_photo_1_path, portfolio_photo_2_path, portfolio_photo_3_path,
      status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      email = excluded.email,
      professional_name = excluded.professional_name,
      age = excluded.age,
      gender = excluded.gender,
      profile_photo_path = excluded.profile_photo_path,
      cni_recto_path = excluded.cni_recto_path,
      cni_verso_path = excluded.cni_verso_path,
      neighborhood_proof_path = excluded.neighborhood_proof_path,
      professional_doc_path = excluded.professional_doc_path,
      portfolio_photo_1_path = excluded.portfolio_photo_1_path,
      portfolio_photo_2_path = excluded.portfolio_photo_2_path,
      portfolio_photo_3_path = excluded.portfolio_photo_3_path,
      status = 'pending',
      updated_at = excluded.updated_at
  `);

  function submitApplication(userId: number, input: SubmitExpertApplicationInput) {
    const user = findUserByIdStmt.get(userId);
    if (!user) {
      throw new AppError(404, 'Compte introuvable.');
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    const existingByEmail = findUserByEmailStmt.get(normalizedEmail);
    if (existingByEmail && existingByEmail.id !== userId) {
      throw new AppError(409, 'Cette adresse email est déjà utilisée par un autre compte.');
    }

    const currentNow = now();

    db.transaction(() => {
      updateUserForExpertStmt.run(
        normalizedEmail,
        input.files.profilePhotoPath,
        userId
      );

      upsertApplicationStmt.run(
        userId,
        normalizedEmail,
        input.professionalName.trim(),
        input.age,
        input.gender,
        input.files.profilePhotoPath,
        input.files.cniRectoPath,
        input.files.cniVersoPath,
        input.files.neighborhoodProofPath,
        input.files.professionalDocPath,
        input.files.portfolioPhoto1Path,
        input.files.portfolioPhoto2Path,
        input.files.portfolioPhoto3Path,
        currentNow,
        currentNow
      );
    })();

    const updatedUser = findUserByIdStmt.get(userId);
    const application = findApplicationByUserIdStmt.get(userId);
    if (!updatedUser || !application) {
      throw new AppError(500, "Erreur lors de l'enregistrement de votre profil expert.");
    }

    return {
      user: serializeUser(updatedUser),
      application: serializeApplication(application),
    };
  }

  function getApplication(userId: number) {
    const user = findUserByIdStmt.get(userId);
    if (!user) {
      throw new AppError(404, 'Compte introuvable.');
    }

    const application = findApplicationByUserIdStmt.get(userId);
    return {
      user: serializeUser(user),
      application: application ? serializeApplication(application) : null,
    };
  }

  function setRole(userId: number, role: UserRole) {
    const user = findUserByIdStmt.get(userId);
    if (!user) {
      throw new AppError(404, 'Compte introuvable.');
    }

    updateUserRoleStmt.run(role, userId);
    const updated = findUserByIdStmt.get(userId);
    if (!updated) {
      throw new AppError(404, 'Compte introuvable.');
    }
    return { user: serializeUser(updated) };
  }

  function cancelApplication(userId: number) {
    const user = findUserByIdStmt.get(userId);
    if (!user) {
      throw new AppError(404, 'Compte introuvable.');
    }

    const application = findApplicationByUserIdStmt.get(userId);
    if (!application) {
      throw new AppError(404, 'Aucune demande expert à annuler.');
    }
    if (application.status !== 'pending') {
      throw new AppError(409, 'Seule une demande en attente peut être annulée.');
    }

    db.transaction(() => {
      deleteApplicationStmt.run(userId);
      resetUserAfterApplicationCancelStmt.run(userId);
    })();

    const updatedUser = findUserByIdStmt.get(userId);
    if (!updatedUser) {
      throw new AppError(404, 'Compte introuvable.');
    }
    return { user: serializeUser(updatedUser) };
  }

  return { submitApplication, getApplication, setRole, cancelApplication };
}

export type ExpertService = ReturnType<typeof createExpertService>;
