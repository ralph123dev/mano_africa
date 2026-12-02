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
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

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

const COUNTRY_CODE = '+237';
const PHONE_LENGTH = 9;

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
  const isValid = /^[26]\d{8}$/.test(digits);

  const handleSubmit = () => {
    if (!isValid) return;
    Keyboard.dismiss();
    router.push({
      pathname: '/otp',
      params: { phone: `${COUNTRY_CODE}${digits}` },
    });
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

            <Text style={styles.title}>{'Votre numéro\nde téléphone'}</Text>
            <Text style={styles.subtitle}>
              Nous vous envoyons un code par SMS.
            </Text>

            <View style={styles.row}>
              <View style={[styles.field, styles.codeBox]}>
                <Text style={styles.fieldText}>{COUNTRY_CODE}</Text>
              </View>
              <TextInput
                style={[styles.field, styles.phoneInput]}
                value={formatPhone(digits)}
                onChangeText={(text) =>
                  setDigits(text.replace(/\D/g, '').slice(0, PHONE_LENGTH))
                }
                placeholder="6 XX XX XX XX"
                placeholderTextColor={COLORS.placeholder}
                keyboardType="number-pad"
                inputMode="numeric"
                textContentType="telephoneNumber"
                autoComplete="tel"
                maxLength={13}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={handleSubmit}
                accessibilityLabel="Numéro de téléphone"
              />
            </View>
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
            <Text style={styles.buttonText}>Recevoir le code</Text>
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
});
