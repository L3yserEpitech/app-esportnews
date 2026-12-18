import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as AppleAuthentication from 'expo-apple-authentication';
import type { SocialLoginData } from '@/services/authService';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  googleWebClientId?: string;
  googleIosClientId?: string;
};

/** L'utilisateur a fermé la fenêtre : pas une erreur à afficher. */
export class SignInCancelled extends Error {
  constructor() {
    super('cancelled');
    Object.setPrototypeOf(this, SignInCancelled.prototype);
  }
}

export const googleSignInAvailable = !!extra.googleWebClientId && (Platform.OS !== 'ios' || !!extra.googleIosClientId);

export async function appleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

export async function signInWithApple(): Promise<SocialLoginData> {
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (!credential.identityToken) throw new Error('Apple n\'a pas renvoyé de jeton');
    // Apple ne donne le nom qu'à la toute première connexion.
    const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ');
    return {
      provider: 'apple',
      id_token: credential.identityToken,
      authorization_code: credential.authorizationCode ?? undefined,
      name: name || undefined,
    };
  } catch (error: any) {
    if (error?.code === 'ERR_REQUEST_CANCELED') throw new SignInCancelled();
    throw error;
  }
}

let googleConfigured = false;

export async function signInWithGoogle(): Promise<SocialLoginData> {
  // Chargé à la demande : le module natif n'existe pas dans Expo Go.
  const { GoogleSignin, isErrorWithCode, statusCodes } = await import('@react-native-google-signin/google-signin');
  if (!googleConfigured) {
    GoogleSignin.configure({
      webClientId: extra.googleWebClientId,
      iosClientId: extra.googleIosClientId || undefined,
    });
    googleConfigured = true;
  }
  try {
    if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Laisse choisir le compte à chaque fois plutôt que de reprendre le dernier.
    await GoogleSignin.signOut().catch(() => undefined);
    const response = await GoogleSignin.signIn();
    if (response.type !== 'success') throw new SignInCancelled();
    const idToken = response.data.idToken;
    if (!idToken) throw new Error('Google n\'a pas renvoyé de jeton');
    return { provider: 'google', id_token: idToken, name: response.data.user.name ?? undefined };
  } catch (error: any) {
    if (error instanceof SignInCancelled) throw error;
    if (isErrorWithCode(error) && (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS)) {
      throw new SignInCancelled();
    }
    throw error;
  }
}
