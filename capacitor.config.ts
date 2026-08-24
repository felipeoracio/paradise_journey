import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Native shell configuration (Android + iOS).
 * The game is a self-contained offline web build; Capacitor only wraps `dist/`.
 * Run `npm run android` / `npm run ios` after installing the native platforms:
 *   npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
 *   npx cap add android && npx cap add ios
 */
const config: CapacitorConfig = {
  appId: 'org.paradisejourney.game',
  appName: 'Paradise Journey',
  webDir: 'dist',
  android: { backgroundColor: '#0d1b2a' },
  ios: { backgroundColor: '#0d1b2a', contentInset: 'always' },
  server: { androidScheme: 'https' },
};

export default config;
