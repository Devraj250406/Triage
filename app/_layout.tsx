/**
 * Root Layout — Font Loading + Theme (Stitch-Accurate)
 *
 * Loads JetBrains Mono + Inter via expo-google-fonts.
 * Uses LIGHT theme per Stitch: Paper surface, Ink text.
 * Dark Ink backgrounds are ONLY for modals/action sheets.
 */

import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import 'react-native-reanimated';
import { colors } from '@/constants/DesignTokens';

// JetBrains Mono weights
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular';
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono/500Medium';
import { JetBrainsMono_600SemiBold } from '@expo-google-fonts/jetbrains-mono/600SemiBold';
import { JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono/700Bold';

// Inter weights
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';

export {
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

// Light theme matching Stitch design system
const TriageLightTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.surface,
    text: colors.onSurface,
    border: colors.outlineVariant30,
    notification: colors.signalAmber,
  },
};

export default function RootLayout() {
  const [loaded, error] = useFonts({
    // JetBrains Mono — The Machine Voice
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
    JetBrainsMono_600SemiBold,
    JetBrainsMono_700Bold,
    // Inter — The Human Voice
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    // Legacy (for any older components)
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return (
    <ThemeProvider value={TriageLightTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="modal"
          options={{
            presentation: 'modal',
            // Modals use Ink background per Stitch rule
            contentStyle: {
              backgroundColor: colors.ink,
            },
          }}
        />
      </Stack>
    </ThemeProvider>
  );
}
