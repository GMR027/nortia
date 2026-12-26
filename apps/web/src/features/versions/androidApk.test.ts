import { describe, expect, it } from 'vitest'
import {
  FALLBACK_ANDROID_APK,
  androidApkPublicUrl,
} from './androidApk'

describe('androidApkPublicUrl', () => {
  it('construye la URL pública del bucket con la ruta codificada', () => {
    expect(
      androidApkPublicUrl(
        'android/Nortia 0.5.apk',
        'https://nortia.example/sb/',
      ),
    ).toBe(
      'https://nortia.example/sb/storage/v1/object/public/app-releases/android/Nortia%200.5.apk',
    )
  })

  it('conserva una versión conocida como respaldo', () => {
    expect(FALLBACK_ANDROID_APK.version).toBe('0.8.0')
    expect(FALLBACK_ANDROID_APK.versionCode).toBe(8)
    expect(FALLBACK_ANDROID_APK.path).toMatch(
      /^android\/nortia-android-0\.8\.0-8\.apk$/,
    )
  })
})
