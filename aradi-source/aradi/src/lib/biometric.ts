// Opening the app with the phone's fingerprint or face instead of typing the password. Phones only.
import { Capacitor } from '@capacitor/core'

const KEY = 'aradi-biometric'
export const biometricOn = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
export const setBiometric = (on: boolean) => { try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY) } catch { /* storage blocked */ } }
/** Has this device been asked once whether to use the fingerprint? */
export const biometricAsked = () => { try { return localStorage.getItem(KEY + '-asked') === '1' } catch { return true } }
export const markBiometricAsked = () => { try { localStorage.setItem(KEY + '-asked', '1') } catch { /* storage blocked */ } }

/** True on a phone that has a fingerprint or face enrolled. */
export async function biometricAvailable(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  try { const { NativeBiometric } = await import('@capgo/capacitor-native-biometric'); return (await NativeBiometric.isAvailable()).isAvailable } catch { return false }
}
/** Shows the system's fingerprint prompt; true only when the phone confirms the person. */
export async function biometricVerify(): Promise<boolean> {
  try {
    const { NativeBiometric } = await import('@capgo/capacitor-native-biometric')
    await NativeBiometric.verifyIdentity({ reason: 'الدخول إلى تطبيق أراضي', title: 'أراضي', subtitle: 'ضع إصبعك للدخول', negativeButtonText: 'كلمة السر' })
    return true
  } catch { return false }
}
