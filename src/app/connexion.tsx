import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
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
import { ApiError, login } from '../services/authApi';
import { saveAuthSession, saveUserProfile } from '../services/authStorage';

const COLORS = {
  bg: '#0B3B24',
  gold: '#C9A227',
  white: '#FFFFFF',
  muted: '#A8B9AE',
  error: '#FCA5A5',
  inputText: '#1E2A24',
  inputBorder: '#DDE5E0',
  placeholder: '#9AA8A0',
};

export default function ConnexionScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleLogin = async () => {
    if (loading) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || !password) {
      setErrorMessage('Entrez une adresse email et un mot de passe valides.');
      return;
    }

    Keyboard.dismiss();
    setErrorMessage(null);
    setLoading(true);
    try {
      const result = await login(normalizedEmail, password);
      await saveAuthSession(result.token, result.user);
      if (result.user.email && result.user.firstName && result.user.lastName &&
          result.user.city && result.user.district) {
        await saveUserProfile({
          email: result.user.email,
          firstName: result.user.firstName,
          lastName: result.user.lastName,
          city: result.user.city,
          district: result.user.district,
          language: result.user.language ?? 'fr',
        });
      }
      router.replace('/(tabs)');
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Impossible de vous connecter. Veuillez réessayer.'
      );
    } finally {
      setLoading(false);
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
            <Text style={styles.title}>Se connecter</Text>
            <Text style={styles.subtitle}>Retrouvez votre compte Môna Africa.</Text>

            <Text style={styles.label}>Adresse email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="nom@exemple.com"
              placeholderTextColor={COLORS.placeholder}
              style={styles.input}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
              returnKeyType="next"
              editable={!loading}
              accessibilityLabel="Adresse email"
            />

            <Text style={styles.label}>Mot de passe</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Votre mot de passe"
              placeholderTextColor={COLORS.placeholder}
              style={styles.input}
              autoCapitalize="none"
              autoCorrect={false}
              secureTextEntry
              textContentType="password"
              autoComplete="current-password"
              returnKeyType="done"
              onSubmitEditing={() => void handleLogin()}
              editable={!loading}
              accessibilityLabel="Mot de passe"
            />

            {errorMessage ? (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {errorMessage}
              </Text>
            ) : null}
          </View>

          <Pressable
            onPress={() => void handleLogin()}
            disabled={loading}
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
            accessibilityRole="button"
            accessibilityState={{ disabled: loading, busy: loading }}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.bg} />
            ) : (
              <Text style={styles.buttonText}>Se connecter</Text>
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
  backIcon: { color: COLORS.white, fontSize: 36, lineHeight: 40 },
  title: {
    marginTop: 40,
    color: COLORS.white,
    fontSize: 32,
    lineHeight: 40,
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 12,
    marginBottom: 30,
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  label: { marginBottom: 8, color: COLORS.white, fontSize: 14 },
  input: {
    height: 56,
    marginBottom: 20,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: COLORS.inputBorder,
    borderRadius: 14,
    backgroundColor: COLORS.white,
    color: COLORS.inputText,
    fontSize: 16,
  },
  errorText: {
    marginTop: 4,
    color: COLORS.error,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  button: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
    backgroundColor: COLORS.gold,
  },
  buttonPressed: { opacity: 0.85 },
  buttonText: { color: COLORS.bg, fontSize: 17, fontWeight: '700' },
});