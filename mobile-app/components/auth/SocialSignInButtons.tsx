import React, { useEffect, useState } from 'react';
import { View, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { Text, ActivityIndicator } from 'react-native-paper';
import * as AppleAuthentication from 'expo-apple-authentication';
import Svg, { Path } from 'react-native-svg';
import { useAuth } from '@/hooks';
import { AuthError } from '@/services/authService';
import { COLORS } from '@/constants/colors';
import { spacing, borderRadius } from '@/constants/theme';
import {
  SignInCancelled,
  appleSignInAvailable,
  googleSignInAvailable,
  signInWithApple,
  signInWithGoogle,
} from '@/utils/socialSignIn';

interface Props {
  /** Appelé une fois connecté (redirection de l'écran). */
  onSignedIn: () => void;
  onError: (message: string) => void;
  disabled?: boolean;
}

function GoogleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

/**
 * « Continuer avec Apple » (iOS) et « Continuer avec Google ». Un compte
 * existant avec la même adresse est retrouvé, sinon il est créé.
 */
export default function SocialSignInButtons({ onSignedIn, onError, disabled }: Props) {
  const { socialLogin } = useAuth();
  const [appleReady, setAppleReady] = useState(false);
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);

  useEffect(() => {
    appleSignInAvailable().then(setAppleReady);
  }, []);

  if (!appleReady && !googleSignInAvailable) return null;

  const run = async (provider: 'apple' | 'google') => {
    if (busy || disabled) return;
    setBusy(provider);
    onError('');
    try {
      const data = provider === 'apple' ? await signInWithApple() : await signInWithGoogle();
      await socialLogin(data);
      onSignedIn();
    } catch (err: any) {
      if (err instanceof SignInCancelled) return;
      console.error(`${provider} sign-in error:`, err);
      if (err instanceof AuthError) {
        if (err.status === undefined) onError('Erreur de connexion. Vérifiez votre réseau.');
        else if (err.status === 400) onError("Votre adresse e-mail n'a pas été partagée, impossible de créer le compte.");
        else if (err.status === 503) onError('Connexion momentanément indisponible, réessayez dans un instant.');
        else onError('La connexion a échoué. Réessayez.');
      } else {
        onError('La connexion a échoué. Réessayez.');
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>ou</Text>
        <View style={styles.dividerLine} />
      </View>

      {appleReady && Platform.OS === 'ios' && (
        <View style={busy || disabled ? styles.dimmed : undefined} pointerEvents={busy || disabled ? 'none' : 'auto'}>
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
            cornerRadius={borderRadius.lg}
            style={styles.appleButton}
            onPress={() => run('apple')}
          />
        </View>
      )}

      {googleSignInAvailable && (
        <TouchableOpacity
          onPress={() => run('google')}
          disabled={!!busy || disabled}
          activeOpacity={0.85}
          style={[styles.googleButton, (busy || disabled) && styles.dimmed]}
          accessibilityRole="button"
          accessibilityLabel="Continuer avec Google"
        >
          {busy === 'google' ? (
            <ActivityIndicator color="#1F1F1F" size="small" />
          ) : (
            <>
              <GoogleLogo />
              <Text style={styles.googleText}>Continuer avec Google</Text>
            </>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  dividerText: {
    color: COLORS.textMuted,
    fontSize: 14,
  },
  appleButton: {
    height: 52,
    width: '100%',
  },
  googleButton: {
    height: 52,
    borderRadius: borderRadius.lg,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleText: {
    color: '#1F1F1F',
    fontSize: 17,
    fontWeight: '600',
  },
  dimmed: {
    opacity: 0.5,
  },
});
