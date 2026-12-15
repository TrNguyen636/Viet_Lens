import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';

import vi from './vi.json';
import en from './en.json';
import ja from './ja.json';

const LANGUAGE_KEY = 'user_preferred_language';

const resources = {
  vi: { translation: vi },
  en: { translation: en },
  ja: { translation: ja },
};

export const normalizeAppLanguage = (lang) => {
  const clean = String(lang || '').trim().toLowerCase();
  if (clean.startsWith('vi')) return 'vi';
  if (clean.startsWith('ja')) return 'ja';
  return 'en';
};

export const getCurrentAppLanguage = () => normalizeAppLanguage(i18n.language);

i18n
  .use(initReactI18next)
  .init({
    compatibilityJSON: 'v3',
    resources,
    lng: 'en', // Ngôn ngữ mặc định ban đầu
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
  });

// Khôi phục ngôn ngữ đã lưu từ AsyncStorage khi ứng dụng khởi động
export const initLanguagePreference = async () => {
  try {
    const savedLang = await AsyncStorage.getItem(LANGUAGE_KEY);
    if (savedLang && ['vi', 'en', 'ja'].includes(savedLang)) {
      await i18n.changeLanguage(savedLang);
      return savedLang;
    }
  } catch (e) {
    console.warn('[i18n] Không đọc được ngôn ngữ lưu trữ:', e);
  }
  return 'en';
};

// Hàm chuyển đổi ngôn ngữ và lưu trữ (luôn lưu AsyncStorage TRƯỚC khi phát sự kiện changeLanguage)
export const changeAppLanguage = async (lang) => {
  try {
    const target = normalizeAppLanguage(lang);
    await AsyncStorage.setItem(LANGUAGE_KEY, target);
    await i18n.changeLanguage(target);
    return target;
  } catch (e) {
    console.warn('[i18n] Lỗi khi đổi ngôn ngữ:', e);
    return getCurrentAppLanguage();
  }
};

export default i18n;
