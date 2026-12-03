import { useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import {
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/* ---------- Couleurs (reprises de la maquette) ---------- */
const COLORS = {
  green: '#0F5132',
  white: '#FFFFFF',
  text: '#1F2A24',
  label: '#5E6D65',
  placeholder: '#A3AFA8',
  border: '#DCE5E0',
  error: '#B3261E',
};

/* ---------- Textes FR / EN ---------- */
type Lang = 'fr' | 'en';

const TEXTS = {
  fr: {
    title: 'Faisons connaissance',
    firstName: 'Prénom',
    lastName: 'Nom',
    city: 'Ville',
    district: 'Quartier',
    language: 'Langue',
    cta: 'Continuer',
    error: 'Entrez au moins 2 caractères',
  },
  en: {
    title: "Let's get to know you",
    firstName: 'First name',
    lastName: 'Last name',
    city: 'City',
    district: 'District',
    language: 'Language',
    cta: 'Continue',
    error: 'Enter at least 2 characters',
  },
} as const;

const LANGS: { code: Lang; label: string }[] = [
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'English' },
];

type FieldName = 'firstName' | 'lastName' | 'city' | 'district';
type TextInputHandle = ComponentRef<typeof TextInput>;

const isValid = (value: string) => value.trim().length >= 2;

/* ---------- Champ de saisie ---------- */
type FieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  placeholder?: string;
  inputRef?: Ref<TextInputHandle>;
  returnKeyType?: 'next' | 'done';
  onSubmitEditing?: () => void;
};

function Field({
  label,
  value,
  onChangeText,
  error,
  placeholder,
  inputRef,
  returnKeyType = 'next',
  onSubmitEditing,
}: FieldProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.placeholder}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={label}
        style={[
          styles.input,
          focused && styles.inputFocused,
          !!error && styles.inputError,
        ]}
      />
      {!!error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

/* ---------- Écran ---------- */
export default function FaisonsConnaissanceScreen() {
  const router = useRouter();

  const [lang, setLang] = useState<Lang>('fr');
  const [values, setValues] = useState<Record<FieldName, string>>({
    firstName: '',
    lastName: '',
    city: '',
    district: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const t = TEXTS[lang];

  useEffect(() => {
    const showSubscription = Keyboard.addListener('keyboardDidShow', () => {
      setKeyboardVisible(true);
    });
    const hideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardVisible(false);
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  const firstNameRef = useRef<TextInputHandle>(null);
  const lastNameRef = useRef<TextInputHandle>(null);
  const cityRef = useRef<TextInputHandle>(null);
  const districtRef = useRef<TextInputHandle>(null);

  const refs: Record<FieldName, { current: TextInputHandle | null }> = {
    firstName: firstNameRef,
    lastName: lastNameRef,
    city: cityRef,
    district: districtRef,
  };

  const setField = (name: FieldName) => (text: string) =>
    setValues((prev) => ({ ...prev, [name]: text }));

  const errorFor = (name: FieldName) =>
    submitted && !isValid(values[name]) ? t.error : undefined;

  const handleContinue = () => {
    setSubmitted(true);

    const order: FieldName[] = ['firstName', 'lastName', 'city', 'district'];
    const firstInvalid = order.find((name) => !isValid(values[name]));
    if (firstInvalid) {
      refs[firstInvalid].current?.focus();
      return;
    }

    // TODO : enregistrer le profil (prénom, nom, ville, quartier, langue)
    // dans la base (ex. Supabase) et appliquer la langue choisie à toute l'app.
    const profile = {
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      city: values.city.trim(),
      district: values.district.trim(),
      language: lang,
    };
    console.log('Profil à enregistrer :', profile);

    router.push({ pathname: '/choix', params: { lang } } as Href);
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      <SafeAreaView edges={['top']} style={styles.header}>
        <Text style={styles.headerTitle} accessibilityRole="header">
          {t.title}
        </Text>
      </SafeAreaView>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Field
            label={t.firstName}
            value={values.firstName}
            onChangeText={setField('firstName')}
            error={errorFor('firstName')}
            placeholder="Paul"
            inputRef={firstNameRef}
            onSubmitEditing={() => lastNameRef.current?.focus()}
          />
          <Field
            label={t.lastName}
            value={values.lastName}
            onChangeText={setField('lastName')}
            error={errorFor('lastName')}
            placeholder="Tchamba"
            inputRef={lastNameRef}
            onSubmitEditing={() => cityRef.current?.focus()}
          />
          <Field
            label={t.city}
            value={values.city}
            onChangeText={setField('city')}
            error={errorFor('city')}
            placeholder="Douala"
            inputRef={cityRef}
            onSubmitEditing={() => districtRef.current?.focus()}
          />
          <Field
            label={t.district}
            value={values.district}
            onChangeText={setField('district')}
            error={errorFor('district')}
            placeholder="Makepe"
            inputRef={districtRef}
            returnKeyType="done"
            onSubmitEditing={handleContinue}
          />

          <View style={styles.field}>
            <Text style={styles.label}>{t.language}</Text>
            <View style={styles.chips} accessibilityRole="radiogroup">
              {LANGS.map(({ code, label }) => {
                const selected = lang === code;
                return (
                  <Pressable
                    key={code}
                    onPress={() => setLang(code)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={label}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Text
                      style={[styles.chipText, selected && styles.chipTextSelected]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {!keyboardVisible ? (
        <SafeAreaView edges={['bottom']} style={styles.footer}>
          <Pressable
            onPress={handleContinue}
            accessibilityRole="button"
            accessibilityLabel={t.cta}
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
          >
            <Text style={styles.buttonText}>{t.cta}</Text>
          </Pressable>
        </SafeAreaView>
      ) : null}
    </View>
  );
}

/* ---------- Styles ---------- */
const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, backgroundColor: COLORS.white },

  header: {
    backgroundColor: COLORS.green,
    paddingHorizontal: 24,
    paddingBottom: 16,
    paddingTop: 12,
  },
  headerTitle: {
    color: COLORS.white,
    fontSize: 19,
    fontWeight: '700',
  },

  content: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 16,
  },

  field: { marginBottom: 18 },
  label: {
    fontSize: 14,
    color: COLORS.label,
    marginBottom: 6,
  },
  input: {
    height: 56,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 16,
    fontSize: 17,
    color: COLORS.text,
    backgroundColor: COLORS.white,
  },
  inputFocused: { borderColor: COLORS.green },
  inputError: { borderColor: COLORS.error },
  errorText: {
    color: COLORS.error,
    fontSize: 13,
    marginTop: 6,
  },

  chips: { flexDirection: 'row', gap: 10 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: {
    backgroundColor: COLORS.green,
    borderColor: COLORS.green,
  },
  chipText: { fontSize: 15, color: COLORS.text },
  chipTextSelected: { color: COLORS.white, fontWeight: '600' },

  footer: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 16,
    backgroundColor: COLORS.white,
  },
  button: {
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: { opacity: 0.88 },
  buttonText: {
    color: COLORS.white,
    fontSize: 17,
    fontWeight: '700',
  },
});
