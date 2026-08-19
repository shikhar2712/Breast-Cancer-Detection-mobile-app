import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'in.amity.acai.breastcareai',
  appName: 'BreastCare AI',
  webDir: 'dist',
  bundledWebRuntime: false,
  android: {
    backgroundColor: '#0d2b33',
  },
  ios: {
    contentInset: 'always',
    backgroundColor: '#0d2b33',
  },
}

export default config
