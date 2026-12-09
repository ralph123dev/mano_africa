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
    // TODO: navigate to sign-up flow
  }, []);

  const handlePhone = useCallback(() => {
    router.push('/phone');
  }, []);

  const handleGoogle = useCallback(() => {
    // TODO: Google auth
  }, []);

  const handleApple = useCallback(() => {
    // TODO: Apple auth
  }, []);

  const handleSignIn = useCallback(() => {
    // TODO: navigate to sign-in flow
  }, []);

  const signUpStyle = ({ pressed }: PressState): StyleProp<ViewStyle> => [
    styles.button,
    styles.signUpButton,
    pressed && styles.buttonPressed,
  ];

  const outlineStyle = ({ pressed }: PressState): StyleProp<ViewStyle> => [
    styles.button,
    styles.outlineButton,
    pressed && styles.buttonPressed,
  ];

  const signInStyle = ({ pressed }: PressState): StyleProp<ViewStyle> => [
    styles.signInLink,
    pressed && { opacity: 0.6 },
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

          {/* Phone button */}
          <Animated.View entering={FadeInDown.delay(900).duration(500)}>
            <Pressable style={outlineStyle} onPress={handlePhone}>
              <View style={styles.phoneIcon} />
              <Text style={styles.outlineButtonText}>
                Continuer par téléphone
              </Text>
            </Pressable>
          </Animated.View>

          {/* Google button */}
          <Animated.View entering={FadeInDown.delay(1000).duration(500)}>
            <Pressable style={outlineStyle} onPress={handleGoogle}>
              <Image
                source={require('../../assets/icones/google_transparent.png')}
                style={styles.socialIcon}
                resizeMode="contain"
              />
              <Text style={styles.outlineButtonText}>
                Continuer avec Google
              </Text>
            </Pressable>
          </Animated.View>

          {/* Apple button */}
          <Animated.View entering={FadeInDown.delay(1100).duration(500)}>
            <Pressable
              style={({ pressed }) => [
                styles.button,
                styles.outlineButton,
                styles.appleButton,
                pressed && styles.buttonPressed,
              ]}
              onPress={handleApple}
            >
              <Image
                source={require('../../assets/icones/appel.png')}
                style={styles.socialIcon}
                resizeMode="contain"
              />
              <Text style={styles.appleButtonText}>
                Continuer avec Apple
              </Text>
            </Pressable>
          </Animated.View>
        </View>

        {/* Sign in link */}
        <Animated.View entering={FadeIn.delay(1300).duration(500)}>
          <Pressable onPress={handleSignIn} style={signInStyle}>
            <Text style={styles.signInText}>Se connecter</Text>
          </Pressable>
        </Animated.View>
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
  appleButton: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  appleButtonText: {
    color: '#151515',
    fontSize: 15,
    fontWeight: '600',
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
  outlineButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#4A4A4A',
  },
  outlineButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  phoneIcon: {
    position: 'absolute',
    left: 20,
    width: 10,
    height: 16,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    borderRadius: 2,
    marginRight: 12,
  },
  socialIcon: {
    position: 'absolute',
    left: 20,
    width: 22,
    height: 22,
  },

  /* ---- Sign in ---- */
  signInLink: {
    marginTop: 8,
    paddingVertical: 4,
  },
  signInText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
