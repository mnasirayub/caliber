import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'dev.lunastudio.app',
  appName: 'My Watch',
  webDir: 'www',
  plugins: {
    // the app is light: dark icons in the phone's status bar whatever the phone's own theme
    SystemBars: { style: 'LIGHT' },
  },
};

export default config;
