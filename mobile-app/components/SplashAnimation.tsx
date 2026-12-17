import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import * as SplashScreen from 'expo-splash-screen';

// « L'éclosion » : l'étoile s'allume au centre, se pose à sa place dans le logo,
// puis le logo grandit à partir d'elle. 2 s en tout, un tap la passe.
const logoSource = require('@/assets/logo_blanc.png');

const BG = '#060B13';
const LOGO_RATIO = 190 / 527;
// Centre et taille de l'étoile dans logo_blanc.png (mesurés sur l'image).
const STAR_X = 0.901;
const STAR_Y = 0.553;
const STAR_H = 0.24;
const STAR_SIZE = 48;
const STAR_PATH = 'M50 0 C54 38 62 46 100 50 C62 54 54 62 50 100 C46 62 38 54 0 50 C38 46 46 38 50 0Z';

const HOLD_UNTIL_MS = 1700; // le logo complet reste affiché jusque-là
const FADE_MS = 300;
const MAX_SPLASH_MS = 4000; // filet de sécurité

const AnimatedSvg = Animated.createAnimatedComponent(Svg);

export default function SplashAnimation({ onFinish }: { onFinish: () => void }) {
  const { width } = useWindowDimensions();
  const logoW = width * 0.74;
  const logoH = logoW * LOGO_RATIO;
  const dx = (STAR_X - 0.5) * logoW;
  const dy = (STAR_Y - 0.5) * logoH;
  const landScale = (logoH * STAR_H) / STAR_SIZE;

  const starIn = useRef(new Animated.Value(0)).current; // 0 → 1 : apparition
  const starMove = useRef(new Animated.Value(0)).current; // 0 → 1 : vers sa place
  const starOpacity = useRef(new Animated.Value(1)).current;
  const logo = useRef(new Animated.Value(0)).current; // 0 → 1 : éclosion
  const screen = useRef(new Animated.Value(1)).current;
  const finishedRef = useRef(false);

  const finish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    Animated.timing(screen, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start(() => onFinish());
  };

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    const hard = setTimeout(finish, MAX_SPLASH_MS);
    let end: ReturnType<typeof setTimeout>;

    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) {
        starOpacity.setValue(0);
        logo.setValue(1);
        end = setTimeout(finish, 600);
        return;
      }
      Animated.parallel([
        Animated.timing(starIn, { toValue: 1, duration: 600, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }),
        Animated.timing(starMove, { toValue: 1, duration: 400, delay: 600, easing: Easing.bezier(0.65, 0, 0.35, 1), useNativeDriver: true }),
        Animated.timing(starOpacity, { toValue: 0, duration: 150, delay: 950, useNativeDriver: true }),
        Animated.timing(logo, { toValue: 1, duration: 600, delay: 880, easing: Easing.out(Easing.back(1.3)), useNativeDriver: true }),
      ]).start();
      end = setTimeout(finish, HOLD_UNTIL_MS);
    });

    return () => {
      clearTimeout(hard);
      clearTimeout(end);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Échelle de l'étoile : 0 → 1,4 à l'apparition, puis 1,4 → taille de l'étoile du logo.
  const appearScale = starIn.interpolate({ inputRange: [0, 1], outputRange: [0, 1.4] });
  const moveScale = starMove.interpolate({ inputRange: [0, 1], outputRange: [1, landScale / 1.4] });
  const rotate = starIn.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '0deg'] });
  const translateX = starMove.interpolate({ inputRange: [0, 1], outputRange: [0, dx] });
  const translateY = starMove.interpolate({ inputRange: [0, 1], outputRange: [0, dy] });
  const logoScale = logo.interpolate({ inputRange: [0, 1], outputRange: [0.04, 1] });
  const logoOpacity = logo.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.container, { opacity: screen }]}>
      <Pressable style={styles.center} onPress={finish} accessibilityLabel="Passer l'animation">
        <Animated.View
          style={{
            width: logoW,
            height: logoH,
            opacity: logoOpacity,
            transformOrigin: `${STAR_X * 100}% ${STAR_Y * 100}%`,
            transform: [{ scale: logoScale }],
          }}
        >
          <Image source={logoSource} style={styles.logo} resizeMode="contain" accessibilityLabel="Esport News" />
        </Animated.View>
        <AnimatedSvg
          viewBox="0 0 100 100"
          width={STAR_SIZE}
          height={STAR_SIZE}
          style={[
            styles.star,
            {
              opacity: starOpacity,
              transform: [{ translateX }, { translateY }, { scale: appearScale }, { scale: moveScale }, { rotate }],
            },
          ]}
        >
          <Path d={STAR_PATH} fill="#FFFFFF" />
        </AnimatedSvg>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: BG,
    zIndex: 1000,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  star: {
    position: 'absolute',
  },
});
