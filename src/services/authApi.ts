import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { AuthUser } from './authStorage';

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

function getApiBaseUrl(): string {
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

async function postJson<TResponse>(
  path: string,
  body: Record<string, unknown>
): Promise<TResponse> {
  const baseUrl = getApiBaseUrl();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12_000);

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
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

export async function requestOtp(phone: string): Promise<OtpRequestResponse> {
  return postJson<OtpRequestResponse>('/auth/otp/request', { phone });
}

export async function resendOtp(phone: string): Promise<OtpRequestResponse> {
  return postJson<OtpRequestResponse>('/auth/otp/resend', { phone });
}

export async function getDevOtp(phone: string): Promise<DevOtpResponse> {
  return postJson<DevOtpResponse>('/auth/otp/dev-code', { phone });
}

export async function verifyOtp(phone: string, code: string): Promise<OtpVerifyResponse> {
  return postJson<OtpVerifyResponse>('/auth/otp/verify', { phone, code });
}
