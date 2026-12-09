import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getAuthToken, getUserProfile } from '../services/authStorage';
const logo = require('../assets/img/logo.png');

const LOGO_SIZE = 180;
const BUTTON_DELAY_MS = 3000;

export default function WelcomeScreen() {
  const [logoOpacity] = useState(() => new Animated.Value(0));
  const [logoScale] = useState(() => new Animated.Value(0.6));
  const [logoLift] = useState(() => new Animated.Value(28));
  const [titleOpacity] = useState(() => new Animated.Value(0));
  const [titleLift] = useState(() => new Animated.Value(12));
  const [buttonOpacity] = useState(() => new Animated.Value(0));
  const [buttonLift] = useState(() => new Animated.Value(16));
  const [showButton, setShowButton] = useState(false);

  const handleContinue = useCallback(async () => {
    const token = await getAuthToken();
    if (!token) {
      router.replace('/(tabs)');
      return;
    }
    const profile = await getUserProfile();
    router.replace(profile ? '/(tabs)' : '/faisons-connaissance');
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([getAuthToken(), getUserProfile()]).then(([token, profile]) => {
      if (!active || !token) return;
      router.replace(profile ? '/(tabs)' : '/faisons-connaissance');
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (cancelled) return;

      if (reduceMotion) {
        [logoOpacity, logoScale, titleOpacity].forEach((value) => value.setValue(1));
        [logoLift, titleLift].forEach((value) => value.setValue(0));
        return;
      }

      Animated.sequence([

        Animated.parallel([
          Animated.timing(logoOpacity, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(logoLift, {
            toValue: 0,
            duration: 700,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(logoScale, {
            toValue: 1,
            friction: 5,
            tension: 70,
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(titleOpacity, {
            toValue: 1,
            duration: 450,
            useNativeDriver: true,
          }),
          Animated.timing(titleLift, {
            toValue: 0,
            duration: 450,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    });

    return () => {
      cancelled = true;
    };
  }, [logoOpacity, logoScale, logoLift, titleOpacity, titleLift]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      setShowButton(true);
      Animated.parallel([
        Animated.timing(buttonOpacity, {
          toValue: 1,
          duration: 350,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(buttonLift, {
          toValue: 0,
          duration: 350,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }, BUTTON_DELAY_MS);

    return () => clearTimeout(timeout);
  }, [buttonLift, buttonOpacity]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.container}>
        <View style={styles.brand}>
          <Animated.Image
            source={logo}
            resizeMode="contain"
            style={[
              styles.logo,
              {
                opacity: logoOpacity,
                transform: [{ translateY: logoLift }, { scale: logoScale }],
              },
            ]}
          />
          <Animated.Text
            style={[
              styles.title,
              { opacity: titleOpacity, transform: [{ translateY: titleLift }] },
            ]}
          >
            Môna Africa
          </Animated.Text>
        </View>

        {showButton && (
          <Animated.View
            style={[
              styles.buttonContainer,
              {
                opacity: buttonOpacity,
                transform: [{ translateY: buttonLift }],
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Continuer"
              android_ripple={{ color: 'rgba(255, 255, 255, 0.18)' }}
              style={({ pressed }) => [
                styles.button,
                pressed && styles.buttonPressed,
              ]}
              onPress={() => void handleContinue()}
            >
              <Text style={styles.buttonText}>Continuer</Text>
            </Pressable>
          </Animated.View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 24, 
  },
  brand: {
    alignItems: 'center',
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: LOGO_SIZE * 0.23,
    overflow: 'hidden',
  },
  title: {
    marginTop: 20,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: '#105133',
  },
  buttonContainer: {
    position: 'absolute',
    left: 24,
    right: 24,
    bottom: 24,
  },
  button: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 50,
    backgroundColor: '#105133',
  },
  buttonPressed: {
    opacity: 0.88,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
  },
});