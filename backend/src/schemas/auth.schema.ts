import { z } from 'zod';

export const otpRequestSchema = z.object({
  phone: z
    .string({ required_error: 'Le numéro de téléphone est requis.' })
    .trim()
    .min(9, 'Numéro de téléphone invalide.')
    .max(20, 'Numéro de téléphone invalide.'),
});

export const otpVerifySchema = z.object({
  phone: z
    .string({ required_error: 'Le numéro de téléphone est requis.' })
    .trim()
    .min(9, 'Numéro de téléphone invalide.')
    .max(20, 'Numéro de téléphone invalide.'),
  code: z
    .string({ required_error: 'Le code OTP est requis.' })
    .trim()
    .regex(/^\d{6}$/, 'Le code OTP doit contenir exactement 6 chiffres.'),
});

export const registrationSchema = z.object({
  email: z.string().trim().email('Adresse email invalide.').max(254),
  password: z.string().min(8, 'Le mot de passe doit contenir au moins 8 caractères.').max(128),
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(120),
  district: z.string().trim().min(2).max(120),
  language: z.enum(['fr', 'en']),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Adresse email invalide.').max(254),
  password: z.string().min(1).max(128),
});
