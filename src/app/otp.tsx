import { router, useLocalSearchParams, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError, resendOtp, verifyOtp } from '../services/authApi';
import { saveAuthSession } from '../services/authStorage';

const COLORS = {
  bg: '#0B3B24',
  gold: '#C9A227',
  goldDisabled: 'rgba(201, 162, 39, 0.45)',
  white: '#FFFFFF',
  muted: '#A8B9AE',
  error: '#FCA5A5',
  success: '#86EFAC',
  inputText: '#1E2A24',
  inputBorder: '#DDE5E0',
  placeholder: '#9AA8A0',
};

const CODE_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 60;
const AUTO_FILL_DELAY_SECONDS = 5;

export default function OtpScreen() {
  const { phone, autoCode } = useLocalSearchParams<{
    phone?: string | string[];
    autoCode?: string | string[];
  }>();
  const phoneNumber = Array.isArray(phone) ? phone[0] : phone;
  const rawAutoCode = Array.isArray(autoCode) ? autoCode[0] : autoCode;
  const initialAutoCode =
    rawAutoCode && /^\d{6}$/.test(rawAutoCode) ? rawAutoCode : '';

  const [code, setCode] = useState('');
  const [pendingAutoCode, setPendingAutoCode] = useState(initialAutoCode);
  const [autoFillCountdown, setAutoFillCountdown] = useState(
    initialAutoCode ? AUTO_FILL_DELAY_SECONDS : 0,
  );
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(RESEND_COOLDOWN_SECONDS);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const isValid = /^\d{6}$/.test(code) && Boolean(phoneNumber);

  useEffect(() => {
    if (!pendingAutoCode) return;

    const timer = setTimeout(() => {
      if (autoFillCountdown <= 1) {
        setCode(pendingAutoCode);
        setPendingAutoCode('');
        setAutoFillCountdown(0);
        setStatusMessage('Code renseigné automatiquement. Cliquez sur Suivant.');
        return;
      }
      setAutoFillCountdown((prev) => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [pendingAutoCode, autoFillCountdown]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleSubmit = async () => {
    if (!isValid || !phoneNumber || loading || resending) return;
    Keyboard.dismiss();
    setErrorMessage(null);
    setStatusMessage(null);
    setLoading(true);

    try {
      const result = await verifyOtp(phoneNumber, code);
      await saveAuthSession(result.token, result.user);
      setStatusMessage('Code vérifié avec succès.');
      router.replace('/faisons-connaissance' as Href);
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : 'Code invalide ou expiré.';
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!phoneNumber || countdown > 0 || resending || loading) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setResending(true);

    try {
      const response = await resendOtp(phoneNumber);
      setCountdown(RESEND_COOLDOWN_SECONDS);
      if (response.autoCode && /^\d{6}$/.test(response.autoCode)) {
        console.log(`[OTP] Nouveau code généré pour ${phoneNumber} : ${response.autoCode}`);
        setCode('');
        setPendingAutoCode(response.autoCode);
        setAutoFillCountdown(AUTO_FILL_DELAY_SECONDS);
      } else {
        setStatusMessage('Un nouveau code a été envoyé par SMS.');
      }
    } catch (error) {
      if (error instanceof ApiError && error.retryAfterSeconds) {
        setCountdown(error.retryAfterSeconds);
      }
      const message =
        error instanceof ApiError
          ? error.message
          : 'Impossible de renvoyer le code pour le moment.';
      setErrorMessage(message);
    } finally {
      setResending(false);
    }
  };

  return (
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

            <Text style={styles.title}>Vérifiez votre numéro</Text>
            <Text style={styles.subtitle}>
              {phoneNumber
                ? initialAutoCode || pendingAutoCode
                  ? `Code de vérification généré pour le ${phoneNumber}.`
                  : `Entrez le code envoyé par SMS au ${phoneNumber}.`
                : 'Entrez le code de vérification.'}
            </Text>

            <TextInput
              style={styles.codeInput}
              value={code}
              onChangeText={(text) => {
                if (pendingAutoCode) {
                  setPendingAutoCode('');
                  setAutoFillCountdown(0);
                }
                setCode(text.replace(/\D/g, '').slice(0, CODE_LENGTH));
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="• • • • • •"
              placeholderTextColor={COLORS.placeholder}
              keyboardType="number-pad"
              inputMode="numeric"
              textContentType="oneTimeCode"
              autoComplete="sms-otp"
              maxLength={CODE_LENGTH}
              editable={!loading}
              returnKeyType="done"
              onSubmitEditing={() => void handleSubmit()}
              accessibilityLabel="Code de vérification à 6 chiffres"
            />

            {errorMessage ? (
              <Text accessibilityLiveRegion="polite" style={styles.errorText}>
                {errorMessage}
              </Text>
            ) : null}

            {pendingAutoCode && autoFillCountdown > 0 ? (
              <Text accessibilityLiveRegion="polite" style={styles.waitingText}>
                Apparition automatique du code dans {autoFillCountdown}s...
              </Text>
            ) : statusMessage ? (
              <Text accessibilityLiveRegion="polite" style={styles.successText}>
                {statusMessage}
              </Text>
            ) : null}

            <Pressable
              onPress={handleResend}
              disabled={countdown > 0 || resending || loading || !phoneNumber}
              style={styles.resendButton}
              accessibilityRole="button"
              accessibilityState={{
                disabled: countdown > 0 || resending || loading || !phoneNumber,
                busy: resending,
              }}
            >
              <Text
                style={[
                  styles.resendText,
                  (countdown > 0 || resending || !phoneNumber) && styles.resendTextDisabled,
                ]}
              >
                {resending
                  ? 'Renvoi en cours...'
                  : countdown > 0
                    ? `Renvoyer le code (${countdown}s)`
                    : 'Renvoyer le code'}
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => void handleSubmit()}
            disabled={!isValid || loading || resending}
            style={({ pressed }) => [
              styles.button,
              (!isValid || loading || resending) && styles.buttonDisabled,
              pressed && !loading && styles.buttonPressed,
            ]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !isValid || loading || resending, busy: loading }}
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
    lineHeight: 21,
    color: COLORS.muted,
  },
  codeInput: {
    height: 60,
    marginTop: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.inputBorder,
    backgroundColor: COLORS.white,
    paddingHorizontal: 16,
    color: COLORS.inputText,
    fontSize: 24,
    letterSpacing: 8,
    textAlign: 'center',
  },
  errorText: {
    marginTop: 12,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.error,
    textAlign: 'center',
  },
  waitingText: {
    marginTop: 12,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.muted,
    textAlign: 'center',
  },
  successText: {
    marginTop: 12,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.success,
    textAlign: 'center',
  },
  resendButton: {
    marginTop: 18,
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  resendText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.gold,
  },
  resendTextDisabled: {
    color: COLORS.muted,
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
});
