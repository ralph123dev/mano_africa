import { BlurTargetView, BlurView } from 'expo-blur';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ComponentRef } from 'react';
import { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Animated,
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, requestOtp } from '../services/authApi';

const COLORS = {
  bg: '#0B3B24',
  gold: '#C9A227',
  goldDisabled: 'rgba(201, 162, 39, 0.45)',
  white: '#FFFFFF',
  muted: '#A8B9AE',
  error: '#FCA5A5',
  inputText: '#1E2A24',
  inputBorder: '#DDE5E0',
  placeholder: '#9AA8A0',
};

const COUNTRY_CODE = '+237';
const PHONE_LENGTH = 9;

function sanitizeCameroonInput(raw: string): string {
  let clean = raw.replace(/\D/g, '');
  if (clean.startsWith('00237')) {
    clean = clean.slice(5);
  } else if (clean.startsWith('237') && clean.length > PHONE_LENGTH) {
    clean = clean.slice(3);
  }
  return clean.slice(0, PHONE_LENGTH);
}

function formatPhone(digits: string) {
  return [
    digits.slice(0, 1),
    digits.slice(1, 3),
    digits.slice(3, 5),
    digits.slice(5, 7),
    digits.slice(7, 9),
  ]
    .filter(Boolean)
    .join(' ');
}

export default function PhoneScreen() {
  const [digits, setDigits] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const blurTarget = useRef<ComponentRef<typeof View> | null>(null);
  const [sheetOffset] = useState(() => new Animated.Value(360));
  const [backdropOpacity] = useState(() => new Animated.Value(0));
  const insets = useSafeAreaInsets();
  const hasRestrictedPrefix = /^62[01]/.test(digits);
  const isValid = /^6\d{8}$/.test(digits) && !hasRestrictedPrefix;

  useEffect(() => {
    if (!errorMessage) return;

    sheetOffset.setValue(360);
    backdropOpacity.setValue(0);
    Animated.parallel([
      Animated.spring(sheetOffset, {
        toValue: 0,
        damping: 24,
        stiffness: 220,
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();
  }, [backdropOpacity, errorMessage, sheetOffset]);

  const dismissError = () => {
    if (!errorMessage) return;

    Animated.parallel([
      Animated.timing(sheetOffset, {
        toValue: 360,
        duration: 240,
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setErrorMessage(null);
    });
  };

  const handleSubmit = async () => {
    if (!isValid || loading) return;
    Keyboard.dismiss();
    setErrorMessage(null);
    setLoading(true);

    const e164Phone = `${COUNTRY_CODE}${digits}`;
    try {
      const response = await requestOtp(e164Phone);
      if (response.autoCode) {
        console.log(`[OTP] Code généré pour ${e164Phone} : ${response.autoCode}`);
      }
      router.push({
        pathname: '/otp',
        params: {
          phone: e164Phone,
          ...(response.autoCode ? { autoCode: response.autoCode } : {}),
        },
      });
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : 'Impossible d’envoyer le code. Veuillez réessayer.';
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.flex}>
      <BlurTargetView ref={blurTarget} style={styles.flex}>
        <SafeAreaView style={styles.safe}>
          <StatusBar style="light" />
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View style={styles.container}>
              <View>
                <Pressable
                  onPress={() => router.back()}
                  hitSlop={12}
                  style={styles.back}
                  accessibilityRole="button"
                  accessibilityLabel="Retour"
                >
                  <Text style={styles.backIcon}>‹</Text>
                </Pressable>

                <Text style={styles.title}>{'Votre numéro\nde téléphone'}</Text>
                <Text style={styles.subtitle}>
                  Un code de vérification sera nécessaire pour continuer.
                </Text>

                <View style={styles.row}>
                  <View style={[styles.field, styles.codeBox]}>
                    <Text style={styles.fieldText}>{COUNTRY_CODE}</Text>
                  </View>
                  <TextInput
                    style={[styles.field, styles.phoneInput]}
                    value={formatPhone(digits)}
                    onChangeText={(text) => {
                      setDigits(sanitizeCameroonInput(text));
                    }}
                    placeholder="6 XX XX XX XX"
                    placeholderTextColor={COLORS.placeholder}
                    keyboardType="number-pad"
                    inputMode="numeric"
                    textContentType="telephoneNumber"
                    autoComplete="tel"
                    maxLength={13}
                    autoFocus
                    editable={!loading}
                    returnKeyType="done"
                    onSubmitEditing={handleSubmit}
                    accessibilityLabel="Numéro de téléphone"
                  />
                </View>
                {hasRestrictedPrefix ? (
                  <Text accessibilityRole="alert" style={styles.validationError}>
                    Les numéros commençant par 620 ou 621 ne sont pas acceptés.
                  </Text>
                ) : null}
              </View>

              <Pressable
                onPress={handleSubmit}
                disabled={!isValid || loading}
                style={({ pressed }) => [
                  styles.button,
                  (!isValid || loading) && styles.buttonDisabled,
                  pressed && !loading && styles.buttonPressed,
                ]}
                accessibilityRole="button"
                accessibilityState={{ disabled: !isValid || loading, busy: loading }}
              >
                {loading ? (
                  <ActivityIndicator color={COLORS.bg} />
                ) : (
                  <Text style={styles.buttonText}>Suivant</Text>
                )}
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </BlurTargetView>

      {errorMessage ? (
        <View style={styles.errorOverlay}>
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { opacity: backdropOpacity }]}
          >
            <BlurView
              blurTarget={blurTarget}
              blurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
              intensity={24}
              tint="dark"
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.scrim} />
          </Animated.View>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={dismissError}
            accessibilityRole="button"
            accessibilityLabel="Fermer le message d’erreur"
          />
          <Animated.View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, 28) },
              { transform: [{ translateY: sheetOffset }] },
            ]}
          >
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Une erreur est survenue</Text>
              <Pressable
                onPress={dismissError}
                hitSlop={8}
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel="Fermer"
              >
                <Text style={styles.closeIcon}>×</Text>
              </Pressable>
            </View>
            <Text accessibilityRole="alert" style={styles.sheetMessage}>
              {errorMessage}
            </Text>
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  flex: { flex: 1 },
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  back: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    marginTop: 8,
    marginLeft: -8,
  },
  backIcon: {
    color: COLORS.white,
    fontSize: 36,
    lineHeight: 40,
  },
  title: {
    marginTop: 40,
    fontSize: 32,
    lineHeight: 40,
    fontWeight: '700',
    color: COLORS.white,
  },
  subtitle: {
    marginTop: 12,
    fontSize: 14,
    color: COLORS.muted,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 28,
  },
  field: {
    height: 60,
    borderRadius: 14,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.inputBorder,
    paddingHorizontal: 16,
  },
  codeBox: {
    width: 96,
    justifyContent: 'center',
  },
  phoneInput: {
    flex: 1,
    fontSize: 18,
    color: COLORS.inputText,
  },
  validationError: {
    marginTop: 8,
    color: COLORS.error,
    fontSize: 13,
  },
  fieldText: {
    fontSize: 18,
    color: COLORS.inputText,
  },
  button: {
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: { backgroundColor: COLORS.goldDisabled },
  buttonPressed: { opacity: 0.85 },
  buttonText: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.bg,
  },
  errorOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.26)',
  },
  sheet: {
    paddingHorizontal: 24,
    paddingTop: 12,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    backgroundColor: COLORS.white,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 18,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    marginBottom: 18,
    borderRadius: 2,
    alignSelf: 'center',
    backgroundColor: '#D5DDD8',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    flex: 1,
    color: COLORS.bg,
    fontSize: 18,
    fontWeight: '700',
  },
  closeButton: {
    width: 32,
    height: 32,
    marginLeft: 12,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2EF',
  },
  closeIcon: {
    marginTop: -2,
    color: '#526057',
    fontSize: 24,
    lineHeight: 28,
  },
  sheetMessage: {
    marginTop: 12,
    color: '#56635B',
    fontSize: 15,
    lineHeight: 22,
  },
});
