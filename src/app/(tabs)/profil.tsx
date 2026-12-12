import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useNavigation, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Dimensions,
    Image,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type ViewStyle,
} from 'react-native';
import Animated, {
    FadeIn,
    FadeInDown,
    FadeInUp,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
    cancelExpertApplication,
    fetchExpertApplication,
    getExpertFileUrl,
    updateUserRole,
} from '../../services/authApi';
import {
    clearAuthSession,
    deleteExpertApplication,
    getAuthToken,
    getAuthUser,
    getExpertApplication,
    getUserProfile,
    saveAuthUser,
    saveExpertApplication,
    saveUserProfile,
    type AuthUser,
    type ExpertApplicationState,
    type UserProfile,
} from '../../services/authStorage';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const IMAGE_HEIGHT = SCREEN_HEIGHT * 0.42;
const BACKGROUND_IMAGE_HEIGHT = SCREEN_WIDTH * (1280 / 720);
const BACKGROUND_IMAGE_OFFSET = -SCREEN_WIDTH * 0.2;

type PressState = { pressed: boolean };

export default function ProfileTab() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [account, setAccount] = useState<{
    token: string;
    user: AuthUser | null;
    profile: UserProfile | null;
    expertApp: ExpertApplicationState | null;
  } | null>(null);
  const [loadingAccount, setLoadingAccount] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [roleSheetVisible, setRoleSheetVisible] = useState(false);
  const [updatingRole, setUpdatingRole] = useState(false);
  const [cancellingApplication, setCancellingApplication] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoadingAccount(true);
      void Promise.all([
        getAuthToken(),
        getAuthUser(),
        getUserProfile(),
        getExpertApplication(),
      ])
        .then(async ([token, user, profile, expertApp]) => {
          if (!active) return;
          if (!token) {
            setAccount(null);
            return;
          }
          setAccount({ token, user, profile, expertApp });

          try {
            const remote = await fetchExpertApplication(token);
            if (!active) return;
            await saveAuthUser(remote.user);
            let nextExpertApp = expertApp;
            if (remote.application) {
              nextExpertApp = {
                email: remote.application.email,
                professionalName: remote.application.professionalName,
                age: remote.application.age,
                gender: remote.application.gender,
                status: remote.application.status,
                profilePhotoUri: expertApp?.profilePhotoUri ?? '',
                profilePhotoFile: remote.application.profilePhotoFile,
                submittedAt: remote.application.updatedAt,
              };
              await saveExpertApplication(nextExpertApp);
            }
            setAccount((prev) =>
              prev
                ? {
                    ...prev,
                    user: remote.user,
                    expertApp: nextExpertApp,
                  }
                : prev
            );
          } catch {
            // Hors ligne ou serveur indisponible : on conserve les données locales
          }
        })
        .catch(() => {
          if (active) setAccount(null);
        })
        .finally(() => {
          if (active) setLoadingAccount(false);
        });
      return () => {
        active = false;
      };
    }, [])
  );

  useEffect(() => {
    if (loadingAccount) return;
    navigation.setOptions({
      tabBarStyle: account
        ? styles.accountTabBar
        : { display: 'none' },
    });
  }, [account, loadingAccount, navigation]);

  const handleSignUp = useCallback(() => {
    router.push('/phone');
  }, []);

  const signUpStyle = ({ pressed }: PressState): StyleProp<ViewStyle> => [
    styles.button,
    styles.signUpButton,
    pressed && styles.buttonPressed,
  ];

  const handleSignOut = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await clearAuthSession();
      setAccount(null);
      router.replace('/');
    } catch {
      Alert.alert('Déconnexion impossible', 'Veuillez réessayer.');
    } finally {
      setLoggingOut(false);
    }
  };

  if (loadingAccount) {
    return (
      <SafeAreaView style={styles.accountScreen} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <ActivityIndicator color="#105133" />
      </SafeAreaView>
    );
  }

  if (account) {
    const profile = account.profile;
    const user = account.user;
    const expertApp = account.expertApp;
    const fullName = [profile?.firstName ?? user?.firstName, profile?.lastName ?? user?.lastName]
      .filter(Boolean)
      .join(' ');
    const displayName = expertApp?.professionalName || fullName || 'Mon compte';
    const initials = displayName
      .split(/\s+/)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const expertStatus = expertApp?.status ?? user?.expertStatus ?? 'none';
    const localPhotoUri = expertApp?.profilePhotoUri || profile?.profilePhotoUri || null;
    const remotePhotoFile = expertApp?.profilePhotoFile || user?.profilePhotoFile || null;

    const handleChooseExpert = () => {
      setRoleSheetVisible(false);
      router.push('/pro/devenir-expert' as Href);
    };

    const handleCancelExpertApplication = () => {
      if (cancellingApplication) return;
      Alert.alert(
        'Annuler la demande ?',
        'Votre demande et les documents envoyés seront supprimés.',
        [
          { text: 'Continuer', style: 'cancel' },
          {
            text: 'Annuler ma demande',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                setCancellingApplication(true);
                try {
                  const response = await cancelExpertApplication(account.token);
                  await saveAuthUser(response.user);
                  await deleteExpertApplication();
                  if (profile) {
                    await saveUserProfile({ ...profile, profilePhotoUri: null });
                  }
                  setAccount((previous) =>
                    previous
                      ? { ...previous, user: response.user, expertApp: null }
                      : previous
                  );
                  setRoleSheetVisible(false);
                } catch {
                  Alert.alert(
                    'Annulation impossible',
                    'Votre demande est toujours enregistrée. Veuillez réessayer.'
                  );
                } finally {
                  setCancellingApplication(false);
                }
              })();
            },
          },
        ]
      );
    };

    const handleStayClient = async () => {
      if (updatingRole) return;
      setUpdatingRole(true);
      try {
        const res = await updateUserRole(account.token, 'client');
        await saveAuthUser(res.user);
        setAccount((prev) => (prev ? { ...prev, user: res.user } : prev));
      } catch {
        // Garde le choix local même si le serveur est temporairement indisponible
        if (user) {
          const updatedUser: AuthUser = { ...user, role: 'client' };
          await saveAuthUser(updatedUser);
          setAccount((prev) => (prev ? { ...prev, user: updatedUser } : prev));
        }
      } finally {
        setUpdatingRole(false);
        setRoleSheetVisible(false);
      }
    };

    return (
      <SafeAreaView style={styles.accountScreen} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <ScrollView contentContainerStyle={styles.accountContent}>
          <View style={styles.accountTopRow}>
            <View>
              <Text style={styles.accountEyebrow}>MÔNA AFRICA</Text>
              <Text style={styles.accountTitle}>Mon profil</Text>
            </View>
            <Pressable
              onPress={() => setRoleSheetVisible(true)}
              style={({ pressed }) => [
                styles.roleSwitchButton,
                pressed && styles.buttonPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Changer de mode client ou expert"
            >
              <Text style={styles.roleSwitchText}>
                {expertStatus === 'pending'
                  ? 'Profil en attente'
                  : expertStatus === 'approved'
                    ? 'Compte Expert'
                    : 'Devenir expert'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.identity}>
            <View style={styles.avatar}>
              {localPhotoUri ? (
                <Image
                  source={{ uri: localPhotoUri }}
                  style={styles.avatarImage}
                />
              ) : remotePhotoFile ? (
                <Image
                  source={{
                    uri: getExpertFileUrl(remotePhotoFile),
                    headers: { Authorization: `Bearer ${account.token}` },
                  }}
                  style={styles.avatarImage}
                />
              ) : (
                <Text style={styles.avatarText}>{initials}</Text>
              )}
            </View>
            <Text style={styles.accountName}>{displayName}</Text>
            {fullName && expertApp?.professionalName ? (
              <Text style={styles.accountSubName}>{fullName}</Text>
            ) : null}
          </View>

          {expertStatus === 'pending' ? (
            <View style={styles.pendingBanner} accessibilityRole="summary">
              <Text style={styles.pendingBadge}>EN ATTENTE DE VALIDATION</Text>
              <Text style={styles.pendingTitle}>
                Votre profil expert est en attente de validation
              </Text>
              <Text style={styles.pendingText}>
                Toutes vos informations et pièces ont bien été enregistrées. Une fois votre
                profil approuvé par notre équipe, toutes les fonctionnalités expert seront
                disponibles.
              </Text>
            </View>
          ) : expertStatus === 'approved' ? (
            <View style={styles.approvedBanner}>
              <Text style={styles.approvedTitle}>Profil expert approuvé</Text>
              <Text style={styles.approvedText}>
                Votre compte professionnel MÔNA PRO est actif.
              </Text>
            </View>
          ) : null}

          <View style={styles.details}>
            {expertApp?.professionalName ? (
              <ProfileDetail label="Nom professionnel" value={expertApp.professionalName} />
            ) : null}
            {expertApp?.age ? (
              <ProfileDetail label="Âge" value={`${expertApp.age} ans`} />
            ) : null}
            {expertApp?.gender ? (
              <ProfileDetail label="Genre" value={expertApp.gender} />
            ) : null}
            <ProfileDetail
              label="Adresse email"
              value={expertApp?.email ?? profile?.email ?? user?.email}
            />
            <ProfileDetail label="Téléphone" value={user?.phone} />
            <ProfileDetail label="Ville" value={profile?.city ?? user?.city} />
            <ProfileDetail label="Quartier" value={profile?.district ?? user?.district} />
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: loggingOut, busy: loggingOut }}
            disabled={loggingOut}
            onPress={() => void handleSignOut()}
            style={({ pressed }) => [
              styles.signOutButton,
              pressed && !loggingOut && styles.buttonPressed,
              loggingOut && styles.buttonDisabled,
            ]}
          >
            {loggingOut ? (
              <ActivityIndicator color="#A7352B" />
            ) : (
              <Text style={styles.signOutText}>Se déconnecter</Text>
            )}
          </Pressable>
        </ScrollView>

        <Modal
          visible={roleSheetVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setRoleSheetVisible(false)}
        >
          <View style={styles.sheetBackdrop}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setRoleSheetVisible(false)}
              accessibilityRole="button"
              accessibilityLabel="Fermer"
            />
            <View
              style={[
                styles.sheetContainer,
                { paddingBottom: Math.max(insets.bottom, 24) },
              ]}
            >
              <View style={styles.sheetHandle} />
              <Text style={styles.sheetTitle}>Que souhaitez-vous faire ?</Text>
              <Text style={styles.sheetSubtitle}>
                {expertStatus === 'pending'
                  ? 'Votre demande est en cours de validation. Vous pouvez l’annuler ici.'
                  : 'Passez à un compte professionnel pour proposer vos services sur Môna Africa.'}
              </Text>

              <Pressable
                onPress={
                  expertStatus === 'pending'
                    ? handleCancelExpertApplication
                    : handleChooseExpert
                }
                disabled={cancellingApplication}
                style={({ pressed }) => [
                  styles.sheetExpertButton,
                  pressed && styles.buttonPressed,
                  cancellingApplication && styles.buttonDisabled,
                ]}
                accessibilityRole="button"
                accessibilityState={{
                  disabled: cancellingApplication,
                  busy: cancellingApplication,
                }}
              >
                {cancellingApplication ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.sheetExpertButtonText}>
                    {expertStatus === 'pending'
                      ? 'Annuler ma demande'
                      : 'Voulez-vous devenir expert ?'}
                  </Text>
                )}
              </Pressable>

              <Pressable
                onPress={() => void handleStayClient()}
                disabled={updatingRole}
                style={({ pressed }) => [
                  styles.sheetClientButton,
                  pressed && !updatingRole && styles.buttonPressed,
                ]}
                accessibilityRole="button"
              >
                {updatingRole ? (
                  <ActivityIndicator color="#105133" />
                ) : (
                  <Text style={styles.sheetClientButtonText}>Rester client</Text>
                )}
              </Pressable>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Background image at top */}
      <Animated.View
        entering={FadeIn.duration(800)}
        style={styles.imageContainer}
      >
        <Image
          source={require('../../assets/img/travailleur.jpeg')}
          style={styles.backgroundImage}
          resizeMode="cover"
        />
        <LinearGradient
          colors={[
            'rgba(230, 239, 232, 0)',
            'rgba(230, 239, 232, 0.12)',
            'rgba(230, 239, 232, 0.58)',
          ]}
          locations={[0, 0.42, 1]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={styles.imageMist}
          pointerEvents="none"
        />
      </Animated.View>

      {/* Content area */}
      <View style={styles.content}>
        {/* Logo */}
        <Animated.View
          entering={FadeInUp.delay(400).duration(600).springify()}
          style={styles.logoWrapper}
        >
          <Image
            source={require('../../assets/img/logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
        </Animated.View>

        {/* Title */}
        <Animated.Text
          entering={FadeInDown.delay(600).duration(600)}
          style={styles.title}
        >
          Du plombier au médecin, tous les métiers réunis
        </Animated.Text>

        {/* Buttons */}
        <View style={styles.buttonsContainer}>
          {/* Sign up button */}
          <Animated.View entering={FadeInDown.delay(800).duration(500)}>
            <Pressable style={signUpStyle} onPress={handleSignUp}>
              <Text style={styles.signUpText}>S&apos;inscrire gratuitement</Text>
            </Pressable>
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(900).duration(500)}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/connexion')}
              style={({ pressed }) => [styles.button, styles.loginButton, pressed && styles.buttonPressed]}
            >
              <Text style={styles.loginText}>Se connecter</Text>
            </Pressable>
          </Animated.View>
        </View>
      </View>

      {/* Bottom safe area padding */}
      <View style={{ height: insets.bottom + 16 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#10291D',
  },
  /* ---- Hero image ---- */
  imageContainer: {
    width: SCREEN_WIDTH,
    height: IMAGE_HEIGHT,
    overflow: 'hidden',
    borderRadius: 16,
  },
  backgroundImage: {
    width: '100%',
    height: BACKGROUND_IMAGE_HEIGHT,
    marginTop: BACKGROUND_IMAGE_OFFSET,
  },
  imageMist: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '58%',
  },

  /* ---- Content ---- */
  content: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 34,
  },

  /* ---- Logo ---- */
  logoWrapper: {
    marginTop: -99,
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#0B6040',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  logo: {
    width: 82,
    height: 82,
    borderRadius: 41,
  },

  /* ---- Title ---- */
  title: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 46,
    marginBottom: 57,
  },

  /* ---- Buttons ---- */
  buttonsContainer: {
    width: '100%',
    gap: 7,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,
    borderRadius: 23,
    paddingHorizontal: 20,
  },
  buttonPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.98 }],
  },
  signUpButton: {
    backgroundColor: '#00C96B',
  },
  signUpText: {
    color: '#000000',
    fontSize: 16,
    fontWeight: '700',
  },
  loginButton: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.72)',
    backgroundColor: 'rgba(16, 41, 29, 0.58)',
  },
  loginText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  accountScreen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  accountContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 28,
  },
  accountEyebrow: {
    color: '#567564',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  accountTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  accountTitle: {
    marginTop: 8,
    color: '#173D2A',
    fontSize: 30,
    fontWeight: '700',
  },
  roleSwitchButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#0F5132',
  },
  roleSwitchText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  identity: {
    alignItems: 'center',
    paddingVertical: 28,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#DCE5E0',
  },
  avatar: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 42,
    backgroundColor: '#E8F2EC',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: { color: '#105133', fontSize: 24, fontWeight: '700' },
  accountName: {
    marginTop: 12,
    color: '#202923',
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  accountSubName: {
    marginTop: 4,
    color: '#5E6D65',
    fontSize: 14,
  },
  pendingBanner: {
    marginTop: 18,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#C9A227',
    backgroundColor: '#FFFBEB',
  },
  pendingBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(201, 162, 39, 0.2)',
    color: '#8C6D11',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  pendingTitle: {
    color: '#1F2A24',
    fontSize: 16,
    fontWeight: '700',
  },
  pendingText: {
    marginTop: 6,
    color: '#4E5B53',
    fontSize: 13,
    lineHeight: 19,
  },
  approvedBanner: {
    marginTop: 18,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#0F5132',
    backgroundColor: '#E8F2EC',
  },
  approvedTitle: {
    color: '#0F5132',
    fontSize: 16,
    fontWeight: '700',
  },
  approvedText: {
    marginTop: 4,
    color: '#234C38',
    fontSize: 13,
    lineHeight: 18,
  },
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  sheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 12,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#DCE5E0',
    marginBottom: 18,
  },
  sheetTitle: {
    color: '#173D2A',
    fontSize: 21,
    fontWeight: '700',
  },
  sheetSubtitle: {
    marginTop: 6,
    marginBottom: 20,
    color: '#5E6D65',
    fontSize: 14,
    lineHeight: 20,
  },
  sheetExpertButton: {
    minHeight: 54,
    borderRadius: 27,
    backgroundColor: '#0F5132',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  sheetExpertButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  sheetClientButton: {
    minHeight: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    borderColor: '#DCE5E0',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetClientButtonText: {
    color: '#1F2A24',
    fontSize: 16,
    fontWeight: '600',
  },
  details: { paddingTop: 8 },
  detailRow: {
    minHeight: 62,
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E9E5',
  },
  detailLabel: { color: '#68756E', fontSize: 12 },
  detailValue: {
    marginTop: 4,
    color: '#202923',
    fontSize: 15,
    fontWeight: '600',
  },
  signOutButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
    borderWidth: 1,
    borderColor: '#E5B8B3',
    borderRadius: 26,
    backgroundColor: '#FFF8F7',
  },
  signOutText: { color: '#A7352B', fontSize: 16, fontWeight: '700' },
  buttonDisabled: { opacity: 0.6 },
  accountTabBar: {
    height: 100,
    marginBottom: 24,
    paddingTop: 5,
    paddingBottom: 5,
    borderTopColor: '#E8ECE9',
    backgroundColor: '#FFFFFF',
  },
});

function ProfileDetail({ label, value }: { label: string; value?: string | null }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value || 'Non renseigné'}</Text>
    </View>
  );
}
