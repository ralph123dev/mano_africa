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
