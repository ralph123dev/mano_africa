import Constants from 'expo-constants';
import { File as ExpoFile } from 'expo-file-system';
import { Platform } from 'react-native';
import type {
    AuthUser,
    ExpertGender,
    ExpertStatus,
    UserRole,
} from './authStorage';

function getMetroHost(): string | null {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    Constants.expoGoConfig?.debuggerHost ??
    null;
  if (!hostUri) return null;
  const host = hostUri.split(':')[0]?.trim();
  return host || null;
}

function isLocalhostUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url);
}

export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured && (Platform.OS === 'web' || !isLocalhostUrl(configured))) {
    return configured.replace(/\/+$/, '');
  }

  if (Platform.OS !== 'web') {
    const metroHost = getMetroHost();
    if (metroHost && metroHost !== 'localhost' && metroHost !== '127.0.0.1') {
      return `http://${metroHost}:4000`;
    }
    if (Platform.OS === 'android') {
      return 'http://10.0.2.2:4000';
    }
  }

  return (configured || 'http://localhost:4000').replace(/\/+$/, '');
}

export function getExpertFileUrl(filename: string): string {
  return `${getApiBaseUrl()}/expert/files/${encodeURIComponent(filename)}`;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly retryAfterSeconds?: number;

  constructor(message: string, status: number, retryAfterSeconds?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function sendRequest<TResponse>(
  path: string,
  options: {
    method: 'GET' | 'POST';
    body?: Record<string, unknown> | FormData;
    token?: string;
    timeoutMs?: number;
  }
): Promise<TResponse> {
  const baseUrl = getApiBaseUrl();
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? 12_000
  );

  const isFormData =
    typeof FormData !== 'undefined' && options.body instanceof FormData;

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method,
      headers: {
        Accept: 'application/json',
        ...(!isFormData && options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body
        ? isFormData
          ? (options.body as FormData)
          : JSON.stringify(options.body)
        : undefined,
      signal: controller.signal,
    });

    let data: Record<string, unknown> = {};
    try {
      data = (await response.json()) as Record<string, unknown>;
    } catch {
      data = {};
    }

    if (!response.ok || data.success === false) {
      const message =
        typeof data.message === 'string' && data.message.trim().length > 0
          ? data.message
          : 'Une erreur est survenue. Veuillez réessayer.';
      const retryAfter =
        typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : undefined;
      throw new ApiError(message, response.status, retryAfter);
    }

    return data as TResponse;
  } catch (error) {
    if (error instanceof ApiError) {
      if (__DEV__) {
        console.error(
          `[Auth API] ${path} failed with code ${error.status}: ${error.message}`
        );
      }
      throw error;
    }
    if (error instanceof Error && error.name === 'AbortError') {
      const apiError = new ApiError(
        "Délai d'attente dépassé. Vérifiez votre connexion.",
        408
      );
      if (__DEV__) {
        console.error(`[Auth API] ${path} failed with code 408:`, error);
      }
      throw apiError;
    }
    const apiError = new ApiError(
      'Impossible de joindre le serveur. Vérifiez votre connexion.',
      0
    );
    if (__DEV__) {
      console.error(`[Auth API] ${baseUrl}${path} failed with code 0:`, error);
    }
    throw apiError;
  } finally {
    clearTimeout(timeoutId);
  }
}

export interface OtpRequestResponse {
  success: true;
  message: string;
  autoCode?: string;
}

export interface OtpVerifyResponse {
  success: true;
  token: string;
  user: AuthUser;
}

export interface DevOtpResponse {
  success: true;
  code: string | null;
}

export interface AccountDetails {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  city: string;
  district: string;
  language: 'fr' | 'en';
}

export interface AuthResponse {
  success: true;
  token: string;
  user: AuthUser;
}

export interface RegistrationResponse {
  success: true;
  user: AuthUser;
}

export interface ServerExpertApplication {
  id: number;
  email: string;
  professionalName: string;
  age: number;
  gender: ExpertGender;
  status: Exclude<ExpertStatus, 'none'>;
  profilePhotoFile: string;
  createdAt: number;
  updatedAt: number;
}

export interface ExpertApplicationResponse {
  success: true;
  message?: string;
  user: AuthUser;
  application: ServerExpertApplication | null;
}

export interface ExpertRoleResponse {
  success: true;
  user: AuthUser;
}

export interface PickedUploadFile {
  uri: string;
  name: string;
  mimeType: string;
}

export interface SubmitExpertApplicationPayload {
  email: string;
  professionalName: string;
  age: number;
  gender: ExpertGender;
  profilePhoto: PickedUploadFile;
  cniRecto: PickedUploadFile;
  cniVerso: PickedUploadFile;
  neighborhoodProof: PickedUploadFile;
  professionalDoc: PickedUploadFile;
  portfolioPhotos: [PickedUploadFile, PickedUploadFile, PickedUploadFile];
}

export async function requestOtp(phone: string): Promise<OtpRequestResponse> {
  return sendRequest<OtpRequestResponse>('/auth/otp/request', {
    method: 'POST',
    body: { phone },
  });
}

export async function resendOtp(phone: string): Promise<OtpRequestResponse> {
  return sendRequest<OtpRequestResponse>('/auth/otp/resend', {
    method: 'POST',
    body: { phone },
  });
}

export async function getDevOtp(phone: string): Promise<DevOtpResponse> {
  return sendRequest<DevOtpResponse>('/auth/otp/dev-code', {
    method: 'POST',
    body: { phone },
  });
}

export async function verifyOtp(phone: string, code: string): Promise<OtpVerifyResponse> {
  return sendRequest<OtpVerifyResponse>('/auth/otp/verify', {
    method: 'POST',
    body: { phone, code },
  });
}

export async function registerAccount(
  token: string,
  details: AccountDetails
): Promise<RegistrationResponse> {
  return sendRequest<RegistrationResponse>('/auth/register', {
    method: 'POST',
    body: { ...details },
    token,
  });
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  return sendRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

async function appendFile(
  formData: FormData,
  field: string,
  file: PickedUploadFile
): Promise<void> {
  if (Platform.OS === 'web') {
    const response = await fetch(file.uri);
    if (!response.ok) {
      throw new Error(`Impossible de lire le fichier ${file.name}.`);
    }
    const content = await response.blob();
    formData.append(field, new Blob([content], { type: file.mimeType }), file.name);
    return;
  }

  formData.append(field, new ExpoFile(file.uri), file.name);
}

export async function submitExpertApplication(
  token: string,
  payload: SubmitExpertApplicationPayload
): Promise<ExpertApplicationResponse> {
  const formData = new FormData();
  formData.append('email', payload.email);
  formData.append('professionalName', payload.professionalName);
  formData.append('age', String(payload.age));
  formData.append('gender', payload.gender);

  await appendFile(formData, 'profilePhoto', payload.profilePhoto);
  await appendFile(formData, 'cniRecto', payload.cniRecto);
  await appendFile(formData, 'cniVerso', payload.cniVerso);
  await appendFile(formData, 'neighborhoodProof', payload.neighborhoodProof);
  await appendFile(formData, 'professionalDoc', payload.professionalDoc);
  for (const photo of payload.portfolioPhotos) {
    await appendFile(formData, 'portfolioPhotos', photo);
  }

  return sendRequest<ExpertApplicationResponse>('/expert/application', {
    method: 'POST',
    body: formData,
    token,
    timeoutMs: 45_000,
  });
}

export async function fetchExpertApplication(
  token: string
): Promise<ExpertApplicationResponse> {
  return sendRequest<ExpertApplicationResponse>('/expert/application', {
    method: 'GET',
    token,
  });
}

export async function cancelExpertApplication(
  token: string
): Promise<ExpertRoleResponse> {
  return sendRequest<ExpertRoleResponse & { application: null }>(
    '/expert/application/cancel',
    { method: 'POST', token }
  );
}

export async function updateUserRole(
  token: string,
  role: UserRole
): Promise<ExpertRoleResponse> {
  return sendRequest<ExpertRoleResponse>('/expert/role', {
    method: 'POST',
    body: { role },
    token,
  });
}
