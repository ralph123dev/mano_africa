import { useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';

const COLORS = {
  bg: '#0B3B24',
  gold: '#C9A227',
  goldDisabled: 'rgba(201, 162, 39, 0.45)',
  white: '#FFFFFF',
  muted: '#A8B9AE',
  inputText: '#1E2A24',
  inputBorder: '#DDE5E0',
  placeholder: '#9AA8A0',
};

const CODE_LENGTH = 6;

export default function OtpScreen() {
  const { phone } = useLocalSearchParams<{ phone?: string | string[] }>();
  const phoneNumber = Array.isArray(phone) ? phone[0] : phone;
  const [code, setCode] = useState('');
  const isValid = /^\d{6}$/.test(code);

  const handleSubmit = () => {
    if (!isValid) return;
    Keyboard.dismiss();
    // TODO: verify the OTP with the configured SMS authentication provider.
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
                ? `Entrez le code envoyé par SMS au ${phoneNumber}.`
                : 'Entrez le code reçu par SMS.'}
            </Text>

            <TextInput
              style={styles.codeInput}
              value={code}
              onChangeText={(text) =>
                setCode(text.replace(/\D/g, '').slice(0, CODE_LENGTH))
              }
              placeholder="• • • • • •"
              placeholderTextColor={COLORS.placeholder}
              keyboardType="number-pad"
              inputMode="numeric"
              textContentType="oneTimeCode"
              autoComplete="sms-otp"
              maxLength={CODE_LENGTH}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleSubmit}
              accessibilityLabel="Code de vérification reçu par SMS"
            />
          </View>

          <Pressable
            onPress={handleSubmit}
            disabled={!isValid}
            style={({ pressed }) => [
              styles.button,
              !isValid && styles.buttonDisabled,
              pressed && styles.buttonPressed,
            ]}
            accessibilityRole="button"
            accessibilityState={{ disabled: !isValid }}
          >
            <Text style={styles.buttonText}>Vérifier le code</Text>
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
