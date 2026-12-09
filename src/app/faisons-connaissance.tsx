import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import CITY_LIST_ASSET from '../../villes.txt';
import { ApiError, registerAccount } from '../services/authApi';
import {
  getAuthToken,
  saveAuthUser,
  saveUserProfile,
  type UserProfile,
} from '../services/authStorage';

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

type Lang = 'fr' | 'en';

const TEXTS = {
  fr: {
    title: 'Faisons connaissance',
    firstName: 'Prénom',
    lastName: 'Nom',
    city: 'Ville',
    district: 'Quartier',
    language: 'Langue',
    email: 'Adresse email',
    password: 'Créer un mot de passe',
    cta: 'Continuer',
    error: 'Entrez au moins 2 caractères',
    emailError: 'Entrez une adresse email valide',
    passwordError: '8 caractères minimum',
  },
  en: {
    title: "Let's get to know you",
    firstName: 'First name',
    lastName: 'Last name',
    city: 'City',
    district: 'District',
    language: 'Language',
    email: 'Email address',
    password: 'Create a password',
    cta: 'Continue',
    error: 'Enter at least 2 characters',
    emailError: 'Enter a valid email address',
    passwordError: 'At least 8 characters',
  },
} as const;

const LANGS: { code: Lang; label: string }[] = [
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'English' },
];

function parseCities(contents: string): string[] {
  return contents
    .split(/\r?\n/)
    .slice(1)
    .map((row) => row.split('\t')[1]?.trim())
    .filter((city): city is string => Boolean(city));
}

type FieldName = 'firstName' | 'lastName' | 'city' | 'district' | 'email' | 'password';
type TextInputHandle = ComponentRef<typeof TextInput>;

const isValid = (value: string) => value.trim().length >= 2;


type FieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  placeholder?: string;
  inputRef?: Ref<TextInputHandle>;
  returnKeyType?: 'next' | 'done';
  onSubmitEditing?: () => void;
  onSelect?: () => void;
  keyboardType?: 'default' | 'email-address';
  autoCapitalize?: 'none' | 'words';
  secureTextEntry?: boolean;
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
  onSelect,
  keyboardType = 'default',
  autoCapitalize = 'words',
  secureTextEntry = false,
}: FieldProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputShell,
          focused && styles.inputFocused,
          !!error && styles.inputError,
        ]}
      >
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={COLORS.placeholder}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          keyboardType={keyboardType}
          secureTextEntry={secureTextEntry}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityLabel={label}
          style={styles.inputValue}
        />
        {onSelect ? (
          <Pressable
            onPress={onSelect}
            style={styles.selectButton}
            accessibilityRole="button"
            accessibilityLabel={`Choisir ${label.toLowerCase()}`}
          >
            <Text style={styles.chevron}>⌄</Text>
          </Pressable>
        ) : null}
      </View>
      {!!error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}


export default function FaisonsConnaissanceScreen() {
  const router = useRouter();

  const [lang, setLang] = useState<Lang>('fr');
  const [values, setValues] = useState<Record<FieldName, string>>({
    firstName: '',
    lastName: '',
    city: '',
    district: '',
    email: '',
    password: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);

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
  const emailRef = useRef<TextInputHandle>(null);
  const passwordRef = useRef<TextInputHandle>(null);
  const cityRef = useRef<TextInputHandle>(null);
  const districtRef = useRef<TextInputHandle>(null);
  const [cities, setCities] = useState<string[]>([]);
  const [cityPickerVisible, setCityPickerVisible] = useState(false);
  const [cityQuery, setCityQuery] = useState('');

  const refs: Record<FieldName, { current: TextInputHandle | null }> = {
    firstName: firstNameRef,
    lastName: lastNameRef,
    email: emailRef,
    password: passwordRef,
    city: cityRef,
    district: districtRef,
  };

  const setField = (name: FieldName) => (text: string) =>
    setValues((prev) => ({ ...prev, [name]: text }));

  useEffect(() => {
    let active = true;

    const loadCities = async () => {
      try {
        const [asset] = await Asset.loadAsync(CITY_LIST_ASSET);
        const contents =
          Platform.OS === 'web'
            ? await (await fetch(asset.uri)).text()
            : asset.localUri
              ? await new File(asset.localUri).text()
              : '';
        if (active) setCities(parseCities(contents));
      } catch {
        if (active) setCities([]);
      }
    };

    void loadCities();
    return () => {
      active = false;
    };
  }, []);

  const filteredCities = cities.filter((city) =>
    city.toLocaleLowerCase().includes(cityQuery.trim().toLocaleLowerCase())
  );
  const customCity = cityQuery.trim();
  const isKnownCity = cities.some(
    (city) => city.toLocaleLowerCase() === customCity.toLocaleLowerCase()
  );

  const selectCity = (city: string) => {
    setField('city')(city);
    setCityPickerVisible(false);
    setCityQuery('');
  };

  const errorFor = (name: FieldName) => {
    if (!submitted) return undefined;
    if (name === 'email') {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())
        ? undefined
        : t.emailError;
    }
    if (name === 'password') {
      return values.password.length >= 8 ? undefined : t.passwordError;
    }
    return isValid(values[name]) ? undefined : t.error;
  };

  const handleContinue = async () => {
    if (submitting) return;
    setSubmitted(true);
    setSubmissionError(null);

    const order: FieldName[] = [
      'firstName',
      'lastName',
      'email',
      'password',
      'city',
      'district',
    ];
    const firstInvalid = order.find((name) => Boolean(errorFor(name)));
    if (firstInvalid) {
      if (firstInvalid in refs) refs[firstInvalid as keyof typeof refs].current?.focus();
      return;
    }

    const token = await getAuthToken();
    if (!token) {
      setSubmissionError('Votre session a expiré. Vérifiez à nouveau votre numéro.');
      router.replace('/phone' as Href);
      return;
    }

    setSubmitting(true);
    const profile: UserProfile = {
      email: values.email.trim().toLowerCase(),
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      city: values.city.trim(),
      district: values.district.trim(),
      language: lang,
    };

    try {
      const result = await registerAccount(token, {
        ...profile,
        password: values.password,
      });
      await saveAuthUser(result.user);
      await saveUserProfile(profile);
      router.replace({ pathname: '/choix', params: { lang } } as Href);
    } catch (error) {
      setSubmissionError(
        error instanceof ApiError
          ? error.message
          : 'Impossible de créer votre compte. Veuillez réessayer.'
      );
    } finally {
      setSubmitting(false);
    }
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
            onSubmitEditing={() => emailRef.current?.focus()}
          />
          <Field
            label={t.email}
            value={values.email}
            onChangeText={setField('email')}
            error={errorFor('email')}
            placeholder="nom@exemple.com"
            inputRef={emailRef}
            keyboardType="email-address"
            autoCapitalize="none"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <Field
            label={t.password}
            value={values.password}
            onChangeText={setField('password')}
            error={errorFor('password')}
            placeholder="8 caractères minimum"
            inputRef={passwordRef}
            autoCapitalize="none"
            secureTextEntry
            onSubmitEditing={() => cityRef.current?.focus()}
          />
          <Field
            label={t.city}
            value={values.city}
            onChangeText={setField('city')}
            error={errorFor('city')}
            placeholder="Douala"
            inputRef={cityRef}
            onSelect={() => {
              setCityQuery('');
              setCityPickerVisible(true);
              Keyboard.dismiss();
            }}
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
          {submissionError ? (
            <Text accessibilityRole="alert" style={styles.errorText}>
              {submissionError}
            </Text>
          ) : null}
          <Pressable
            onPress={() => void handleContinue()}
            disabled={submitting}
            accessibilityRole="button"
            accessibilityLabel={t.cta}
            accessibilityState={{ busy: submitting, disabled: submitting }}
            style={({ pressed }) => [styles.button, submitting && styles.buttonDisabled, pressed && styles.buttonPressed]}
          >
            <Text style={styles.buttonText}>{submitting ? 'Création du compte...' : t.cta}</Text>
          </Pressable>
        </SafeAreaView>
      ) : null}

      <Modal
        visible={cityPickerVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setCityPickerVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setCityPickerVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Fermer la liste des villes"
          />
          <View style={styles.citySheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Choisir une ville</Text>
            <TextInput
              value={cityQuery}
              onChangeText={setCityQuery}
              placeholder="Rechercher ou saisir une ville"
              placeholderTextColor={COLORS.placeholder}
              autoCapitalize="words"
              autoCorrect={false}
              style={styles.citySearch}
              accessibilityLabel="Rechercher une ville"
            />
            {customCity && !isKnownCity ? (
              <Pressable
                onPress={() => selectCity(customCity)}
                style={styles.customCityOption}
                accessibilityRole="button"
              >
                <Text style={styles.customCityText}>
                  Utiliser « {customCity} »
                </Text>
              </Pressable>
            ) : null}
            <FlatList
              data={filteredCities}
              keyExtractor={(city) => city}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <Text style={styles.emptyCities}>Aucune ville trouvée.</Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => selectCity(item)}
                  style={styles.cityOption}
                  accessibilityRole="button"
                >
                  <Text style={styles.cityOptionText}>{item}</Text>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>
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
  inputShell: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 14,
    backgroundColor: COLORS.white,
  },
  inputValue: {
    flex: 1,
    height: 56,
    paddingHorizontal: 16,
    fontSize: 17,
    color: COLORS.text,
  },
  inputFocused: { borderColor: COLORS.green },
  inputError: { borderColor: COLORS.error },
  selectButton: {
    width: 48,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevron: { color: COLORS.green, fontSize: 25, lineHeight: 28 },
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
  buttonDisabled: { opacity: 0.65 },
  buttonText: {
    color: COLORS.white,
    fontSize: 17,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.42)',
  },
  citySheet: {
    maxHeight: '82%',
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 24,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: COLORS.white,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    marginBottom: 18,
    borderRadius: 2,
    backgroundColor: COLORS.border,
  },
  sheetTitle: {
    marginBottom: 14,
    color: COLORS.text,
    fontSize: 20,
    fontWeight: '700',
  },
  citySearch: {
    height: 50,
    marginBottom: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    color: COLORS.text,
    fontSize: 16,
  },
  cityOption: {
    minHeight: 48,
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  cityOptionText: { color: COLORS.text, fontSize: 16 },
  customCityOption: {
    minHeight: 48,
    justifyContent: 'center',
    marginBottom: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#E8F2EC',
  },
  customCityText: { color: COLORS.green, fontSize: 15, fontWeight: '600' },
  emptyCities: {
    paddingVertical: 20,
    color: COLORS.label,
    textAlign: 'center',
  },
});
