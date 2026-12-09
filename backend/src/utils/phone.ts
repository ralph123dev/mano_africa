import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { AppError } from './errors';

/**
 * Normalise et valide un numéro mobile camerounais au format E.164 (+2376XXXXXXXX).
 * Rejette tout numéro qui n'est pas un mobile camerounais valide à 9 chiffres commençant par 6.
 */
export function normalizeCameroonMobile(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new AppError(400, 'Veuillez saisir un numéro de téléphone camerounais valide.');
  }

  const digits = trimmed.replace(/\D/g, '');
  const nationalCandidate = digits.startsWith('00237')
    ? digits.slice(5)
    : digits.startsWith('237')
      ? digits.slice(3)
      : digits;
  if (/^62[01]/.test(nationalCandidate)) {
    throw new AppError(400, 'Les numéros commençant par 620 ou 621 ne sont pas acceptés.');
  }

  const parsed = parsePhoneNumberFromString(trimmed, 'CM');
  if (!parsed || !parsed.isValid() || parsed.country !== 'CM') {
    throw new AppError(400, 'Numéro de téléphone camerounais invalide.');
  }

  const national = parsed.nationalNumber;
  const type = parsed.getType();
  const isMobile = type === 'MOBILE' || type === 'FIXED_LINE_OR_MOBILE';

  if (!isMobile || !/^6\d{8}$/.test(national)) {
    throw new AppError(
      400,
      'Seuls les numéros mobiles camerounais (+237 6XX XX XX XX) sont acceptés.'
    );
  }

  return parsed.number;
}

/**
 * Masque un numéro E.164 pour les logs serveur (ex: +2376****6789).
 */
export function maskPhone(e164: string): string {
  if (e164.length <= 8) return '***';
  return `${e164.slice(0, 5)}****${e164.slice(-3)}`;
}
