import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';

/* ---------- Routes à brancher ---------- */
// TODO : adapter vers l'accueil client final si différent de '/(tabs)'
const ROUTE_CLIENT = '/(tabs)';
// TODO : créer et brancher le premier écran MÔNA PRO (profil 1/3)
const ROUTE_PRO = '/pro/profil-1';

/* ---------- Images locales ---------- */
// TODO : ajouter src/assets/img/choix-client.jpg et src/assets/img/choix-pro.jpg,
// puis remplacer null par require('../assets/img/choix-client.jpg') et require('../assets/img/choix-pro.jpg').
const CARD_IMAGES: Record<Role, ImageSource | null> = {
  client: null,
  pro: null,
};

/* ---------- Couleurs ---------- */
const COLORS = {
  bg: '#0A3B25',
  green: '#0F5132',
  greenDark: '#062617',
  gold: '#C9A227',
  white: '#FFFFFF',
  subtitleClient: '#D4DDD8',
  cardBorderIdle: 'rgba(255, 255, 255, 0.14)',
};

/* ---------- Traductions FR / EN ---------- */
type Lang = 'fr' | 'en';
type Role = 'client' | 'pro';

const TEXTS = {
  fr: {
    welcome: 'Bienvenue !',
    question: 'Que souhaitez-vous faire ?',
    clientTitle: 'Je cherche un professionnel',
    clientSubtitle: 'Plombier, électricien, ménagère…',
    proTitle: 'Je propose mes services',
    proSubtitle: 'MÔNA PRO · inscription gratuite',
  },
  en: {
    welcome: 'Welcome!',
    question: 'What would you like to do?',
    clientTitle: "I'm looking for a professional",
    clientSubtitle: 'Plumber, electrician, cleaner…',
    proTitle: 'I offer my services',
    proSubtitle: 'MÔNA PRO · free sign-up',
  },
} as const;

function saveRole(role: Role): void {
  // TODO : enregistrer le rôle choisi ('client' | 'pro') dans la base de données
  void role;
}

type RoleOption = {
  role: Role;
  title: string;
  subtitle: string;
  subtitleColor: string;
  route: string;
};

/* ---------- Écran ---------- */
export default function ChoixRoleScreen() {
  const router = useRouter();
  const { lang: rawLang } = useLocalSearchParams<{ lang?: string | string[] }>();
  const { height: windowHeight } = useWindowDimensions();

  const resolvedLang = Array.isArray(rawLang) ? rawLang[0] : rawLang;
  const lang: Lang = resolvedLang === 'en' ? 'en' : 'fr';
  const t = TEXTS[lang];

  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isCompactScreen = windowHeight < 680;
  const cardHeight = isCompactScreen ? 138 : 160;

  useEffect(() => {
    return () => {
      if (navTimerRef.current) {
        clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  const options: RoleOption[] = [
    {
      role: 'client',
      title: t.clientTitle,
      subtitle: t.clientSubtitle,
      subtitleColor: COLORS.subtitleClient,
      route: ROUTE_CLIENT,
    },
    {
      role: 'pro',
      title: t.proTitle,
      subtitle: t.proSubtitle,
      subtitleColor: COLORS.gold,
      route: ROUTE_PRO,
    },
  ];

  const handleSelect = (option: RoleOption) => {
    if (selectedRole !== null) return;
    setSelectedRole(option.role);
    saveRole(option.role);

    navTimerRef.current = setTimeout(() => {
      router.push(option.route as Href);
    }, 200);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="light" />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          isCompactScreen && styles.contentCompact,
        ]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={[styles.header, isCompactScreen && styles.headerCompact]}>
          <Text style={styles.title} accessibilityRole="header">
            {t.welcome}
            {'\n'}
            {t.question}
          </Text>
        </View>

        <View style={styles.cards}>
          {options.map((option) => {
            const isSelected = selectedRole === option.role;
            const imageSource = CARD_IMAGES[option.role];

            return (
              <Pressable
                key={option.role}
                onPress={() => handleSelect(option)}
                accessibilityRole="button"
                accessibilityLabel={`${option.title}, ${option.subtitle}`}
                accessibilityState={{ selected: isSelected }}
                style={({ pressed }) => [
                  styles.card,
                  { height: cardHeight },
                  isSelected && styles.cardSelected,
                  pressed && styles.cardPressed,
                ]}
              >
                {imageSource ? (
                  <Image
                    source={imageSource}
                    style={styles.cardMedia}
                    contentFit="cover"
                  />
                ) : (
                  <LinearGradient
                    colors={[COLORS.green, COLORS.greenDark]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.cardMedia}
                  />
                )}

                <LinearGradient
                  colors={['rgba(0, 0, 0, 0.05)', 'rgba(0, 0, 0, 0.78)']}
                  locations={[0.25, 1]}
                  start={{ x: 0.5, y: 0 }}
                  end={{ x: 0.5, y: 1 }}
                  style={styles.cardScrim}
                  pointerEvents="none"
                />

                <View style={styles.cardTextContainer}>
                  <Text style={styles.cardTitle}>{option.title}</Text>
                  <Text
                    style={[styles.cardSubtitle, { color: option.subtitleColor }]}
                  >
                    {option.subtitle}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/* ---------- Styles ---------- */
const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 24,
  },
  contentCompact: {
    paddingTop: 18,
    paddingBottom: 16,
  },
  header: {
    marginBottom: 32,
  },
  headerCompact: {
    marginBottom: 20,
  },
  title: {
    color: COLORS.white,
    fontSize: 30,
    lineHeight: 38,
    fontWeight: '700',
  },
  cards: {
    gap: 16,
  },
  card: {
    width: '100%',
    borderRadius: 22,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    borderWidth: 2,
    borderColor: COLORS.cardBorderIdle,
    backgroundColor: COLORS.green,
  },
  cardSelected: {
    borderColor: COLORS.gold,
  },
  cardPressed: {
    opacity: 0.88,
  },
  cardMedia: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  cardScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  cardTextContainer: {
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  cardTitle: {
    color: COLORS.white,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
  },
  cardSubtitle: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
});
