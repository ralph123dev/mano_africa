import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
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

const COLORS = {
  green: '#0F5132',
  greenDark: '#0A3B25',
  gold: '#C9A227',
  white: '#FFFFFF',
  ink: '#1F2A24',
  muted: '#66756D',
  border: '#DCE5E0',
  pale: '#F3F7F4',
  error: '#B3261E',
};

type ProProfile = {
  photo: string | null;
  trade: string;
  experience: string;
  district: string;
  zones: string;
  description: string;
};

type InputProps = {
  label: string;
  value: string;
  placeholder: string;
  onChangeText: (value: string) => void;
  multiline?: boolean;
  keyboardType?: 'default' | 'number-pad';
};

function FormInput({
  label,
  value,
  placeholder,
  onChangeText,
  multiline = false,
  keyboardType = 'default',
}: InputProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.muted}
        autoCapitalize={multiline ? 'sentences' : 'words'}
        autoCorrect={multiline}
        keyboardType={keyboardType}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={[styles.input, multiline && styles.multilineInput]}
      />
    </View>
  );
}

export default function ProProfileScreen() {
  const [profile, setProfile] = useState<ProProfile>({
    photo: null,
    trade: '',
    experience: '',
    district: '',
    zones: '',
    description: '',
  });
  const [errorMessage, setErrorMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const updateProfile = (name: keyof ProProfile, value: string) => {
    setProfile((current) => ({ ...current, [name]: value }));
    if (errorMessage) setErrorMessage('');
  };

  const choosePhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!result.canceled) updateProfile('photo', result.assets[0].uri);
    } catch {
      Alert.alert('Galerie indisponible', 'Impossible d’ouvrir vos photos pour le moment.');
    }
  };

  const handleSubmit = () => {
    const experience = Number(profile.experience);
    if (
      !profile.photo ||
      !profile.trade.trim() ||
      !profile.experience.trim() ||
      !Number.isInteger(experience) ||
      experience < 0 ||
      !profile.district.trim() ||
      !profile.zones.trim() ||
      !profile.description.trim()
    ) {
      setErrorMessage('Complétez tous les champs et ajoutez une photo de profil.');
      return;
    }

    setSubmitting(true);
    console.log('Profil professionnel à enregistrer :', {
      ...profile,
      trade: profile.trade.trim(),
      experienceYears: experience,
      district: profile.district.trim(),
      zones: profile.zones.split(',').map((zone) => zone.trim()).filter(Boolean),
      description: profile.description.trim(),
    });
    setSubmitting(false);
    Alert.alert(
      'Profil complété',
      'Le formulaire est prêt. La sauvegarde en ligne du profil sera disponible prochainement.',
      [{ text: 'OK', onPress: () => router.replace('/(tabs)') }]
    );
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <SafeAreaView edges={['top']} style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Retour"
        >
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          Votre profil professionnel
        </Text>
        <Text style={styles.subtitle}>Présentez votre savoir-faire</Text>
      </SafeAreaView>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Pressable
            onPress={choosePhoto}
            style={styles.photoPicker}
            accessibilityRole="button"
            accessibilityLabel="Choisir une photo de profil dans la galerie"
          >
            {profile.photo ? (
              <Image source={{ uri: profile.photo }} style={styles.photo} />
            ) : (
              <View style={styles.photoPlaceholder}>
                <Text style={styles.cameraIcon}>📷</Text>
                <Text style={styles.photoLabel}>Ajouter une photo</Text>
              </View>
            )}
            {profile.photo ? (
              <View style={styles.changePhotoBadge}>
                <Text style={styles.changePhotoText}>📷</Text>
              </View>
            ) : null}
          </Pressable>

          <FormInput
            label="Votre métier"
            value={profile.trade}
            placeholder="Ex. mécanicien, plombier"
            onChangeText={(value) => updateProfile('trade', value)}
          />
          <FormInput
            label="Années d’expérience"
            value={profile.experience}
            placeholder="Ex. 5"
            keyboardType="number-pad"
            onChangeText={(value) => updateProfile('experience', value.replace(/\D/g, ''))}
          />
          <FormInput
            label="Votre quartier"
            value={profile.district}
            placeholder="Ex. Bonamoussadi"
            onChangeText={(value) => updateProfile('district', value)}
          />
          <FormInput
            label="Zones où vous proposez vos services"
            value={profile.zones}
            placeholder="Ex. Akwa, Deido, Bonanjo"
            onChangeText={(value) => updateProfile('zones', value)}
          />
          <FormInput
            label="Description de votre métier"
            value={profile.description}
            placeholder="Décrivez votre expérience et les services proposés"
            multiline
            onChangeText={(value) => updateProfile('description', value)}
          />

          {errorMessage ? (
            <Text style={styles.errorText} accessibilityLiveRegion="polite">
              {errorMessage}
            </Text>
          ) : null}

          <Pressable
            onPress={handleSubmit}
            disabled={submitting}
            style={({ pressed }) => [styles.submitButton, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            {submitting ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.submitText}>Terminer mon profil</Text>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.white },
  flex: { flex: 1 },
  header: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 22,
    backgroundColor: COLORS.greenDark,
  },
  backButton: { width: 44, height: 40, justifyContent: 'center', marginLeft: -8 },
  backText: { color: COLORS.white, fontSize: 36, lineHeight: 40 },
  title: { marginTop: 8, color: COLORS.white, fontSize: 25, lineHeight: 32, fontWeight: '700' },
  subtitle: { marginTop: 5, color: '#D5E3D9', fontSize: 14 },
  content: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 36 },
  photoPicker: {
    alignSelf: 'center',
    width: 124,
    height: 124,
    marginBottom: 26,
    borderRadius: 62,
    borderWidth: 2,
    borderColor: COLORS.green,
    backgroundColor: COLORS.pale,
  },
  photoPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', height: '100%', borderRadius: 62 },
  cameraIcon: { fontSize: 28 },
  photoLabel: { marginTop: 4, color: COLORS.green, fontSize: 12, fontWeight: '600' },
  changePhotoBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: COLORS.white,
    backgroundColor: COLORS.gold,
  },
  changePhotoText: { fontSize: 17 },
  field: { marginBottom: 18 },
  label: { marginBottom: 7, color: COLORS.ink, fontSize: 14, fontWeight: '600' },
  input: {
    minHeight: 54,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    color: COLORS.ink,
    backgroundColor: COLORS.white,
    fontSize: 16,
  },
  multilineInput: { minHeight: 120, paddingTop: 14 },
  errorText: { marginBottom: 14, color: COLORS.error, fontSize: 13, lineHeight: 19 },
  submitButton: {
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 27,
    backgroundColor: COLORS.green,
  },
  submitText: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.86 },
});
