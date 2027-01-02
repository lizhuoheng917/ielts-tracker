import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'me.zhuoheng.lexi.tracker',
  appName: 'Lexi Tracker',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 300,
      backgroundColor: '#f8f9fc',
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: false,
    },
  },
}

export default config
