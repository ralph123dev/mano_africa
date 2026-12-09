import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback } from 'react';
import {
    Dimensions,
    Image,
    Pressable,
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const IMAGE_HEIGHT = SCREEN_HEIGHT * 0.42;
const BACKGROUND_IMAGE_HEIGHT = SCREEN_WIDTH * (1280 / 720);
const BACKGROUND_IMAGE_OFFSET = -SCREEN_WIDTH * 0.2;

type PressState = { pressed: boolean };

export default function ProfileTab() {
  const insets = useSafeAreaInsets();

  const handleSignUp = useCallback(() => {
    router.push('/phone');
  }, []);

  const signUpStyle = ({ pressed }: PressState): StyleProp<ViewStyle> => [
    styles.button,
    styles.signUpButton,
    pressed && styles.buttonPressed,
  ];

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
});
