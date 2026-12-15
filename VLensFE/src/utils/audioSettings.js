import AsyncStorage from '@react-native-async-storage/async-storage';

export const AUTOPLAY_STORAGE_KEY = '@vietlens_autoplay_audio';

export async function getAutoPlayAudio() {
  try {
    const val = await AsyncStorage.getItem(AUTOPLAY_STORAGE_KEY);
    return val === 'true';
  } catch (err) {
    console.warn('[audioSettings] Failed to read autoplay setting:', err?.message);
    return false;
  }
}

export async function setAutoPlayAudio(enabled) {
  try {
    await AsyncStorage.setItem(AUTOPLAY_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch (err) {
    console.warn('[audioSettings] Failed to save autoplay setting:', err?.message);
  }
}
