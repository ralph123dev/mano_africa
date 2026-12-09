import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { router, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import CameraCaptureModal from '../../components/CameraCaptureModal';
import {
  ApiError,
  submitExpertApplication,
  type PickedUploadFile,
} from '../../services/authApi';
import {
  getAuthToken,
  getAuthUser,
  getUserProfile,
  saveAuthUser,
  saveExpertApplication,
  saveUserProfile,
  type ExpertGender,
} from '../../services/authStorage';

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
  successBg: '#E8F2EC',
};

const TOTAL_STEPS = 4;
const GENDERS: ExpertGender[] = ['Homme', 'Femme', 'Autre'];

type DocSlotKey = 'cniRecto' | 'cniVerso' | 'neighborhoodProof' | 'professionalDoc';
type PortfolioSlotIndex = 0 | 1 | 2;

type PickerTarget =
  | { kind: 'doc'; key: DocSlotKey; title: string; allowDocument: boolean }
  | { kind: 'portfolio'; index: PortfolioSlotIndex; title: string };

const STEP_TITLES: Record<number, { title: string; subtitle: string }> = {
  1: {
    title: 'Photo & Email',
    subtitle: 'Prenez un selfie avec votre caméra avant et renseignez votre email.',
  },
  2: {
    title: 'Identité professionnelle',
    subtitle: 'Renseignez votre nom professionnel, votre âge et votre genre.',
  },
  3: {
    title: 'Pièces justificatives',
    subtitle: 'Ajoutez votre CNI (recto/verso), justificatif de quartier et document pro.',
  },
  4: {
    title: 'Anciennes réalisations',
    subtitle: 'Ajoutez 3 photos de vos travaux précédents pour finaliser votre dossier.',
  },
};

function persistLocalSelfie(uri: string): string {
  if (Platform.OS === 'web') return uri;
  try {
    const target = new File(Paths.document, `expert-selfie-${Date.now()}.jpg`);
    new File(uri).copy(target);
    return target.uri;
  } catch {
    return uri;
  }
}

export default function DevenirExpertScreen() {
  const [step, setStep] = useState(1);

  // Étape 1
  const [profilePhoto, setProfilePhoto] = useState<PickedUploadFile | null>(null);
  const [email, setEmail] = useState('');

  // Étape 2
  const [professionalName, setProfessionalName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<ExpertGender | null>(null);

  // Étape 3
  const [cniRecto, setCniRecto] = useState<PickedUploadFile | null>(null);
  const [cniVerso, setCniVerso] = useState<PickedUploadFile | null>(null);
  const [neighborhoodProof, setNeighborhoodProof] = useState<PickedUploadFile | null>(null);
  const [professionalDoc, setProfessionalDoc] = useState<PickedUploadFile | null>(null);

  // Étape 4
  const [portfolioPhotos, setPortfolioPhotos] = useState<
    [PickedUploadFile | null, PickedUploadFile | null, PickedUploadFile | null]
  >([null, null, null]);

  // UI & Modals
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cameraModal, setCameraModal] = useState<{
    visible: boolean;
    mode: 'selfie' | 'document';
    title: string;
    onDone: (file: PickedUploadFile) => void;
  }>({
    visible: false,
    mode: 'selfie',
    title: 'Selfie de profil',
    onDone: () => {},
  });
  const [sourceSheet, setSourceSheet] = useState<PickerTarget | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([getAuthUser(), getUserProfile()]).then(([user, profile]) => {
      if (!active) return;
      const existingEmail = profile?.email || user?.email || '';
      if (existingEmail) setEmail(existingEmail);
    });
    return () => {
      active = false;
    };
  }, []);

  const clearError = () => {
    if (errorMessage) setErrorMessage(null);
  };

  const assignTargetFile = (target: PickerTarget, file: PickedUploadFile) => {
    clearError();
    if (target.kind === 'doc') {
      if (target.key === 'cniRecto') setCniRecto(file);
      else if (target.key === 'cniVerso') setCniVerso(file);
      else if (target.key === 'neighborhoodProof') setNeighborhoodProof(file);
      else setProfessionalDoc(file);
      return;
    }

    setPortfolioPhotos((prev) => {
      const next: [
        PickedUploadFile | null,
        PickedUploadFile | null,
        PickedUploadFile | null,
      ] = [prev[0], prev[1], prev[2]];
      next[target.index] = file;
      return next;
    });
  };

  const openSelfieCamera = () => {
    clearError();
    setCameraModal({
      visible: true,
      mode: 'selfie',
      title: 'Selfie de profil (caméra avant)',
      onDone: (file) => setProfilePhoto(file),
    });
  };

  const pickFromGallery = async (target: PickerTarget) => {
    setSourceSheet(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.65,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        assignTargetFile(target, {
          uri: asset.uri,
          name: asset.fileName ?? `image-${Date.now()}.jpg`,
          mimeType: asset.mimeType ?? 'image/jpeg',
        });
      }
    } catch {
      Alert.alert('Galerie indisponible', 'Impossible d’ouvrir vos photos.');
    }
  };

  const pickDocumentFile = async (target: PickerTarget) => {
    setSourceSheet(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        assignTargetFile(target, {
          uri: asset.uri,
          name: asset.name || `document-${Date.now()}.pdf`,
          mimeType: asset.mimeType ?? 'application/pdf',
        });
      }
    } catch {
      Alert.alert('Documents indisponibles', 'Impossible d’importer le fichier.');
    }
  };

  const openBackCameraForTarget = (target: PickerTarget) => {
    setSourceSheet(null);
    setCameraModal({
      visible: true,
      mode: 'document',
      title: target.title,
      onDone: (file) => assignTargetFile(target, file),
    });
  };

  const handleBack = () => {
    clearError();
    if (step > 1) {
      setStep((s) => s - 1);
      return;
    }
    router.back();
  };

  const handleNext = () => {
    clearError();

    if (step === 1) {
      if (!profilePhoto) {
        setErrorMessage('Prenez un selfie avec la caméra avant pour votre photo de profil.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setErrorMessage('Entrez une adresse email valide.');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (professionalName.trim().length < 2) {
        setErrorMessage('Entrez votre nom professionnel (2 caractères minimum).');
        return;
      }
      const parsedAge = Number(age.trim());
      if (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 100) {
        setErrorMessage('Entrez un âge valide (18 ans minimum).');
        return;
      }
      if (!gender) {
        setErrorMessage('Sélectionnez votre genre.');
        return;
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      if (!cniRecto || !cniVerso || !neighborhoodProof || !professionalDoc) {
        setErrorMessage(
          'Ajoutez la CNI (recto et verso), le justificatif de quartier et le document professionnel.'
        );
        return;
      }
      setStep(4);
    }
  };

  const handleValidate = async () => {
    if (submitting) return;
    clearError();

    const [p1, p2, p3] = portfolioPhotos;
    if (!p1 || !p2 || !p3) {
      setErrorMessage('Ajoutez les 3 photos de vos anciennes réalisations.');
      return;
    }

    if (
      !profilePhoto ||
      !gender ||
      !cniRecto ||
      !cniVerso ||
      !neighborhoodProof ||
      !professionalDoc
    ) {
      setErrorMessage('Certaines informations sont manquantes.');
      return;
    }

    const token = await getAuthToken();
    if (!token) {
      Alert.alert('Session expirée', 'Veuillez vous reconnecter.');
      router.replace('/phone' as Href);
      return;
    }

    const parsedAge = Number(age.trim());
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedProName = professionalName.trim();

    setSubmitting(true);
    try {
      const response = await submitExpertApplication(token, {
        email: trimmedEmail,
        professionalName: trimmedProName,
        age: parsedAge,
        gender,
        profilePhoto,
        cniRecto,
        cniVerso,
        neighborhoodProof,
        professionalDoc,
        portfolioPhotos: [p1, p2, p3],
      });

      const savedSelfieUri = persistLocalSelfie(profilePhoto.uri);

      await saveAuthUser(response.user);
      const currentProfile = await getUserProfile();
      await saveUserProfile({
        email: trimmedEmail,
        firstName: currentProfile?.firstName ?? response.user.firstName ?? '',
        lastName: currentProfile?.lastName ?? response.user.lastName ?? '',
        city: currentProfile?.city ?? response.user.city ?? '',
        district: currentProfile?.district ?? response.user.district ?? '',
        language: currentProfile?.language ?? response.user.language ?? 'fr',
        profilePhotoUri: savedSelfieUri,
      });

      await saveExpertApplication({
        email: trimmedEmail,
        professionalName: trimmedProName,
        age: parsedAge,
        gender,
        status: response.application?.status ?? 'pending',
        profilePhotoUri: savedSelfieUri,
        profilePhotoFile: response.application?.profilePhotoFile ?? null,
        submittedAt: Date.now(),
      });

      router.replace('/(tabs)/profil' as Href);
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : "Impossible d'enregistrer votre dossier expert. Réessayez.";
      setErrorMessage(message);
    } finally {
      setSubmitting(false);
    }
  };

  const stepMeta = STEP_TITLES[step];

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <SafeAreaView edges={['top']} style={styles.header}>
        <View style={styles.headerTopRow}>
          <Pressable
            onPress={handleBack}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Retour"
          >
            <Text style={styles.backText}>‹</Text>
          </Pressable>
          <Text style={styles.stepBadge}>
            Étape {step} / {TOTAL_STEPS}
          </Text>
        </View>

        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${(step / TOTAL_STEPS) * 100}%` },
            ]}
          />
        </View>

        <Text style={styles.title} accessibilityRole="header">
          {stepMeta.title}
        </Text>
        <Text style={styles.subtitle}>{stepMeta.subtitle}</Text>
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
          {step === 1 ? (
            <View>
              <Pressable
                onPress={openSelfieCamera}
                style={({ pressed }) => [
                  styles.selfiePicker,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Activer la caméra avant pour prendre un selfie de profil"
              >
                {profilePhoto ? (
                  <Image
                    source={{ uri: profilePhoto.uri }}
                    style={styles.selfiePreview}
                  />
                ) : (
                  <View style={styles.selfiePlaceholder}>
                    <Text style={styles.cameraEmoji}>🤳</Text>
                    <Text style={styles.selfieLabel}>Prendre un selfie</Text>
                    <Text style={styles.selfieHint}>Caméra avant</Text>
                  </View>
                )}
              </Pressable>

              <Pressable
                onPress={openSelfieCamera}
                style={styles.retakeLink}
                accessibilityRole="button"
              >
                <Text style={styles.retakeLinkText}>
                  {profilePhoto
                    ? 'Reprendre le selfie (caméra avant)'
                    : 'Ouvrir la caméra avant'}
                </Text>
              </Pressable>

              <View style={styles.field}>
                <Text style={styles.label}>Adresse email</Text>
                <TextInput
                  value={email}
                  onChangeText={(val) => {
                    setEmail(val);
                    clearError();
                  }}
                  placeholder="exemple@email.com"
                  placeholderTextColor={COLORS.muted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                  accessibilityLabel="Adresse email"
                />
              </View>
            </View>
          ) : null}

          {step === 2 ? (
            <View>
              <View style={styles.field}>
                <Text style={styles.label}>Nom professionnel</Text>
                <TextInput
                  value={professionalName}
                  onChangeText={(val) => {
                    setProfessionalName(val);
                    clearError();
                  }}
                  placeholder="Ex. Atelier Kamga Électricité"
                  placeholderTextColor={COLORS.muted}
                  autoCapitalize="words"
                  style={styles.input}
                  accessibilityLabel="Nom professionnel"
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Âge</Text>
                <TextInput
                  value={age}
                  onChangeText={(val) => {
                    setAge(val.replace(/\D/g, '').slice(0, 2));
                    clearError();
                  }}
                  placeholder="Ex. 28"
                  placeholderTextColor={COLORS.muted}
                  keyboardType="number-pad"
                  maxLength={2}
                  style={styles.input}
                  accessibilityLabel="Âge"
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Genre</Text>
                <View style={styles.genderRow} accessibilityRole="radiogroup">
                  {GENDERS.map((item) => {
                    const selected = gender === item;
                    return (
                      <Pressable
                        key={item}
                        onPress={() => {
                          setGender(item);
                          clearError();
                        }}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        style={[
                          styles.genderChip,
                          selected && styles.genderChipSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.genderText,
                            selected && styles.genderTextSelected,
                          ]}
                        >
                          {item}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          ) : null}

          {step === 3 ? (
            <View style={styles.cardsGap}>
              <UploadDocCard
                label="CNI — Photo recto"
                hint="Face avant de la carte nationale d'identité"
                file={cniRecto}
                onPress={() =>
                  setSourceSheet({
                    kind: 'doc',
                    key: 'cniRecto',
                    title: 'CNI — Recto',
                    allowDocument: false,
                  })
                }
              />
              <UploadDocCard
                label="CNI — Photo verso"
                hint="Face arrière de la carte nationale d'identité"
                file={cniVerso}
                onPress={() =>
                  setSourceSheet({
                    kind: 'doc',
                    key: 'cniVerso',
                    title: 'CNI — Verso',
                    allowDocument: false,
                  })
                }
              />
              <UploadDocCard
                label="Justificatif de quartier"
                hint="Facture ENEO, Camwater, etc."
                file={neighborhoodProof}
                onPress={() =>
                  setSourceSheet({
                    kind: 'doc',
                    key: 'neighborhoodProof',
                    title: 'Justificatif de quartier',
                    allowDocument: true,
                  })
                }
              />
              <UploadDocCard
                label="Document professionnel"
                hint="Attestation, diplôme, registre ou carte pro"
                file={professionalDoc}
                onPress={() =>
                  setSourceSheet({
                    kind: 'doc',
                    key: 'professionalDoc',
                    title: 'Document professionnel',
                    allowDocument: true,
                  })
                }
              />
            </View>
          ) : null}

          {step === 4 ? (
            <View style={styles.cardsGap}>
              {([0, 1, 2] as const).map((idx) => {
                const file = portfolioPhotos[idx];
                return (
                  <Pressable
                    key={idx}
                    onPress={() =>
                      setSourceSheet({
                        kind: 'portfolio',
                        index: idx,
                        title: `Réalisation ${idx + 1}`,
                      })
                    }
                    style={({ pressed }) => [
                      styles.portfolioCard,
                      file && styles.cardUploaded,
                      pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Ajouter la photo de réalisation ${idx + 1}`}
                  >
                    {file ? (
                      <Image
                        source={{ uri: file.uri }}
                        style={styles.portfolioThumb}
                      />
                    ) : (
                      <View style={styles.portfolioThumbPlaceholder}>
                        <Text style={styles.portfolioPlus}>+</Text>
                      </View>
                    )}
                    <View style={styles.cardMeta}>
                      <Text style={styles.cardTitle}>
                        Photo réalisation {idx + 1} / 3
                      </Text>
                      <Text style={styles.cardSub}>
                        {file
                          ? 'Photo ajoutée · Appuyer pour modifier'
                          : 'Caméra ou galerie'}
                      </Text>
                    </View>
                    {file ? <Text style={styles.checkBadge}>✓</Text> : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {errorMessage ? (
            <Text accessibilityLiveRegion="polite" style={styles.errorText}>
              {errorMessage}
            </Text>
          ) : null}
        </ScrollView>

        <SafeAreaView edges={['bottom']} style={styles.footer}>
          {step < TOTAL_STEPS ? (
            <Pressable
              onPress={handleNext}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.primaryButtonText}>Suivant</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => void handleValidate()}
              disabled={submitting}
              style={({ pressed }) => [
                styles.primaryButton,
                submitting && styles.disabledButton,
                pressed && !submitting && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ disabled: submitting, busy: submitting }}
            >
              {submitting ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.primaryButtonText}>Valider</Text>
              )}
            </Pressable>
          )}
        </SafeAreaView>
      </KeyboardAvoidingView>

      <CameraCaptureModal
        visible={cameraModal.visible}
        mode={cameraModal.mode}
        title={cameraModal.title}
        onClose={() => setCameraModal((prev) => ({ ...prev, visible: false }))}
        onCapture={cameraModal.onDone}
      />

      <Modal
        visible={sourceSheet !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSourceSheet(null)}
      >
        <View style={styles.sheetBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setSourceSheet(null)}
          />
          {sourceSheet ? (
            <View style={styles.sheet}>
              <View style={styles.sheetHandle} />
              <Text style={styles.sheetTitle}>{sourceSheet.title}</Text>

              <Pressable
                onPress={() => openBackCameraForTarget(sourceSheet)}
                style={({ pressed }) => [
                  styles.sheetOption,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.sheetOptionText}>
                  Prendre une photo (caméra)
                </Text>
              </Pressable>

              <Pressable
                onPress={() => void pickFromGallery(sourceSheet)}
                style={({ pressed }) => [
                  styles.sheetOption,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.sheetOptionText}>
                  Choisir dans la galerie
                </Text>
              </Pressable>

              {sourceSheet.kind === 'doc' && sourceSheet.allowDocument ? (
                <Pressable
                  onPress={() => void pickDocumentFile(sourceSheet)}
                  style={({ pressed }) => [
                    styles.sheetOption,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={styles.sheetOptionText}>
                    Importer un document (PDF / fichier)
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => setSourceSheet(null)}
                style={styles.sheetCancel}
                accessibilityRole="button"
              >
                <Text style={styles.sheetCancelText}>Annuler</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

function UploadDocCard({
  label,
  hint,
  file,
  onPress,
}: {
  label: string;
  hint: string;
  file: PickedUploadFile | null;
  onPress: () => void;
}) {
  const isPdf = file?.mimeType === 'application/pdf';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.docCard,
        file && styles.cardUploaded,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {file && !isPdf ? (
        <Image source={{ uri: file.uri }} style={styles.docThumb} />
      ) : (
        <View style={styles.docThumbPlaceholder}>
          <Text style={styles.docThumbIcon}>{isPdf ? 'PDF' : '📄'}</Text>
        </View>
      )}
      <View style={styles.cardMeta}>
        <Text style={styles.cardTitle}>{label}</Text>
        <Text style={styles.cardSub} numberOfLines={1}>
          {file ? file.name : hint}
        </Text>
      </View>
      {file ? (
        <Text style={styles.checkBadge}>✓</Text>
      ) : (
        <Text style={styles.addBadge}>+</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.white },
  flex: { flex: 1 },
  header: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 20,
    backgroundColor: COLORS.greenDark,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 44,
    height: 40,
    justifyContent: 'center',
    marginLeft: -8,
  },
  backText: { color: COLORS.white, fontSize: 36, lineHeight: 40 },
  stepBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(201, 162, 39, 0.22)',
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '700',
  },
  progressTrack: {
    height: 4,
    marginTop: 8,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.gold,
    borderRadius: 2,
  },
  title: {
    marginTop: 14,
    color: COLORS.white,
    fontSize: 25,
    lineHeight: 31,
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 4,
    color: '#D5E3D9',
    fontSize: 14,
    lineHeight: 20,
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 28,
  },
  selfiePicker: {
    alignSelf: 'center',
    width: 136,
    height: 136,
    borderRadius: 68,
    borderWidth: 2.5,
    borderColor: COLORS.green,
    backgroundColor: COLORS.pale,
    overflow: 'hidden',
  },
  selfiePreview: {
    width: '100%',
    height: '100%',
  },
  selfiePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  cameraEmoji: { fontSize: 30 },
  selfieLabel: {
    marginTop: 6,
    color: COLORS.green,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  selfieHint: {
    marginTop: 2,
    color: COLORS.muted,
    fontSize: 11,
  },
  retakeLink: {
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 22,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  retakeLinkText: {
    color: COLORS.green,
    fontSize: 14,
    fontWeight: '600',
  },
  field: { marginBottom: 18 },
  label: {
    marginBottom: 7,
    color: COLORS.ink,
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    minHeight: 54,
    paddingHorizontal: 15,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 14,
    color: COLORS.ink,
    backgroundColor: COLORS.white,
    fontSize: 16,
  },
  genderRow: {
    flexDirection: 'row',
    gap: 10,
  },
  genderChip: {
    flex: 1,
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },
  genderChipSelected: {
    borderColor: COLORS.green,
    backgroundColor: COLORS.green,
  },
  genderText: {
    color: COLORS.ink,
    fontSize: 15,
    fontWeight: '600',
  },
  genderTextSelected: {
    color: COLORS.white,
  },
  cardsGap: {
    gap: 14,
  },
  docCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    gap: 12,
  },
  portfolioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    gap: 12,
  },
  cardUploaded: {
    borderColor: COLORS.green,
    backgroundColor: COLORS.pale,
  },
  docThumb: {
    width: 56,
    height: 56,
    borderRadius: 10,
  },
  docThumbPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: COLORS.successBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docThumbIcon: {
    color: COLORS.green,
    fontSize: 15,
    fontWeight: '700',
  },
  portfolioThumb: {
    width: 64,
    height: 64,
    borderRadius: 12,
  },
  portfolioThumbPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: COLORS.successBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  portfolioPlus: {
    color: COLORS.green,
    fontSize: 26,
    fontWeight: '600',
  },
  cardMeta: {
    flex: 1,
  },
  cardTitle: {
    color: COLORS.ink,
    fontSize: 15,
    fontWeight: '700',
  },
  cardSub: {
    marginTop: 3,
    color: COLORS.muted,
    fontSize: 13,
  },
  addBadge: {
    color: COLORS.green,
    fontSize: 22,
    fontWeight: '600',
    paddingHorizontal: 6,
  },
  checkBadge: {
    color: COLORS.green,
    fontSize: 18,
    fontWeight: '700',
    paddingHorizontal: 6,
  },
  errorText: {
    marginTop: 16,
    color: COLORS.error,
    fontSize: 13,
    lineHeight: 19,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 16,
    backgroundColor: COLORS.white,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  primaryButton: {
    minHeight: 54,
    borderRadius: 27,
    backgroundColor: COLORS.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.65,
  },
  primaryButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  sheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 28,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    marginBottom: 16,
  },
  sheetTitle: {
    color: COLORS.ink,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 14,
  },
  sheetOption: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.pale,
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  sheetOptionText: {
    color: COLORS.ink,
    fontSize: 15,
    fontWeight: '600',
  },
  sheetCancel: {
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  sheetCancelText: {
    color: COLORS.muted,
    fontSize: 15,
    fontWeight: '600',
  },
});
