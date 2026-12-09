import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'mona_africa_auth_token';
const USER_KEY = 'mona_africa_auth_user';
const PROFILE_KEY = 'mona_africa_user_profile';
const EXPERT_APP_KEY = 'mona_africa_expert_application';

export type ExpertStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type UserRole = 'client' | 'pro';
export type ExpertGender = 'Homme' | 'Femme' | 'Autre';

export interface AuthUser {
  id: number;
  phone: string;
  createdAt: number;
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  city?: string | null;
  district?: string | null;
  language?: 'fr' | 'en';
  role?: UserRole;
  expertStatus?: ExpertStatus;
  profilePhotoFile?: string | null;
}

export interface UserProfile {
  email: string;
  firstName: string;
  lastName: string;
  city: string;
  district: string;
  language: 'fr' | 'en';
  profilePhotoUri?: string | null;
}

export interface ExpertApplicationState {
  email: string;
  professionalName: string;
  age: number;
  gender: ExpertGender;
  status: Exclude<ExpertStatus, 'none'>;
  profilePhotoUri: string;
  profilePhotoFile?: string | null;
  submittedAt: number;
}

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
    return null;
  }
  return SecureStore.getItemAsync(key);
}

async function deleteItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function saveAuthSession(token: string, user: AuthUser): Promise<void> {
  await setItem(TOKEN_KEY, token);
  await setItem(USER_KEY, JSON.stringify(user));
}

export async function getAuthToken(): Promise<string | null> {
  return getItem(TOKEN_KEY);
}

export async function getAuthUser(): Promise<AuthUser | null> {
  const value = await getItem(USER_KEY);
  if (!value) return null;
  try {
    return JSON.parse(value) as AuthUser;
  } catch {
    return null;
  }
}

export async function saveAuthUser(user: AuthUser): Promise<void> {
  await setItem(USER_KEY, JSON.stringify(user));
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  await setItem(PROFILE_KEY, JSON.stringify(profile));
}

export async function getUserProfile(): Promise<UserProfile | null> {
  const value = await getItem(PROFILE_KEY);
  if (!value) return null;
  try {
    return JSON.parse(value) as UserProfile;
  } catch {
    return null;
  }
}

export async function saveExpertApplication(
  application: ExpertApplicationState
): Promise<void> {
  await setItem(EXPERT_APP_KEY, JSON.stringify(application));
}

export async function getExpertApplication(): Promise<ExpertApplicationState | null> {
  const value = await getItem(EXPERT_APP_KEY);
  if (!value) return null;
  try {
    return JSON.parse(value) as ExpertApplicationState;
  } catch {
    return null;
  }
}

export async function deleteExpertApplication(): Promise<void> {
  await deleteItem(EXPERT_APP_KEY);
}

export async function clearAuthSession(): Promise<void> {
  await deleteItem(TOKEN_KEY);
  await deleteItem(USER_KEY);
  await deleteItem(PROFILE_KEY);
  await deleteItem(EXPERT_APP_KEY);
}
