import { Capacitor } from '@capacitor/core';

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isAndroidNative(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function getPlatformLabel(): 'Android (APK)' | 'Web / PWA (iPhone & Desktop)' {
  return isAndroidNative() ? 'Android (APK)' : 'Web / PWA (iPhone & Desktop)';
}
