import AsyncStorage from '@react-native-async-storage/async-storage';
import heritageSeedData from '../assets/data/heritageSeed.json';
import { adaptHeritageList } from '../utils/heritageAdapter';
import { getCurrentAppLanguage, normalizeAppLanguage } from '../locales/i18n';

const OFFLINE_STORAGE_PREFIX = '@vietlens_offline_heritages_v2_';
const OFFLINE_TIMESTAMP_KEY = '@vietlens_offline_heritages_synced_at';

const getOfflineStorageKey = (language) =>
  `${OFFLINE_STORAGE_PREFIX}${normalizeAppLanguage(language || getCurrentAppLanguage())}`;

/**
 * Ghép bản dịch đa ngôn ngữ cho danh sách di tích từ mảng translations (hỗ trợ cả vi, en, ja)
 */
export function applyTranslations(heritages = [], translations = [], language = null) {
  const normalizedLang = normalizeAppLanguage(language || getCurrentAppLanguage());
  const normalizedRows = (heritages || []).map((item) => ({
    ...item,
    imageUrl: item.imageUrl || item.image_url,
  }));

  if (!Array.isArray(translations) || translations.length === 0) {
    return normalizedRows;
  }

  const byHeritageId = new Map();
  translations.forEach((tr) => {
    if (tr.language_code?.toLowerCase() === normalizedLang) {
      byHeritageId.set(tr.heritage_id, tr);
    }
  });

  if (byHeritageId.size === 0) {
    return normalizedRows;
  }

  return normalizedRows.map((item) => {
    const tr = byHeritageId.get(item.id);
    if (!tr) return item;
    return {
      ...item,
      name: tr.name || item.name,
      description: tr.description || item.description,
      category: tr.category || item.category,
      province: tr.province || item.province,
      address: tr.address || item.address,
    };
  });
}

/**
 * Đọc dữ liệu hạt giống gốc nhúng sẵn trong ứng dụng theo đúng ngôn ngữ
 */
export function getSeedHeritages(language = null) {
  try {
    const targetLang = normalizeAppLanguage(language || getCurrentAppLanguage());
    const heritages = heritageSeedData?.heritages || [];
    const translations = heritageSeedData?.translations || [];
    const translated = applyTranslations(heritages, translations, targetLang);
    return adaptHeritageList(translated);
  } catch (err) {
    console.warn('[offlineStorageService] Lỗi đọc seed data:', err.message);
    return [];
  }
}

/**
 * Lấy danh sách di sản ngoại tuyến theo đúng ngôn ngữ (tách biệt vi / en / ja):
 * 1. Đọc từ ngăn AsyncStorage riêng của ngôn ngữ đó
 * 2. Nếu chưa có hoặc lỗi, lập tức nạp từ heritageSeed.json đúng ngôn ngữ
 */
export async function getOfflineHeritages(language = null) {
  const targetLang = normalizeAppLanguage(language || getCurrentAppLanguage());
  const storageKey = getOfflineStorageKey(targetLang);

  try {
    const cachedJson = await AsyncStorage.getItem(storageKey);
    if (cachedJson) {
      const parsed = JSON.parse(cachedJson);
      if (Array.isArray(parsed?.heritages) && parsed.heritages.length > 0) {
        return adaptHeritageList(parsed.heritages);
      }
    }
  } catch (err) {
    console.warn('[offlineStorageService] Không đọc được AsyncStorage, chuyển sang seed data:', err.message);
  }

  // Fallback an toàn tuyệt đối sang dữ liệu hạt giống nhúng sẵn theo đúng ngôn ngữ
  return getSeedHeritages(targetLang);
}

/**
 * Lưu trữ danh sách di sản mới nhất từ Backend/Supabase vào đúng ngăn của ngôn ngữ tương ứng
 */
export async function saveOfflineHeritages(heritages = [], language = null) {
  if (!Array.isArray(heritages) || heritages.length === 0) return false;
  try {
    const targetLang = normalizeAppLanguage(
      typeof language === 'string' ? language : getCurrentAppLanguage()
    );
    const storageKey = getOfflineStorageKey(targetLang);
    const payload = {
      version: 2,
      language: targetLang,
      savedAt: new Date().toISOString(),
      heritages,
    };
    await AsyncStorage.setItem(storageKey, JSON.stringify(payload));
    await AsyncStorage.setItem(OFFLINE_TIMESTAMP_KEY, new Date().toISOString());
    return true;
  } catch (err) {
    console.warn('[offlineStorageService] Lỗi lưu AsyncStorage:', err.message);
    return false;
  }
}

/**
 * Lấy mốc thời gian đồng bộ thành công gần nhất
 */
export async function getLastSyncedTime() {
  try {
    return await AsyncStorage.getItem(OFFLINE_TIMESTAMP_KEY);
  } catch {
    return null;
  }
}

export default {
  applyTranslations,
  getSeedHeritages,
  getOfflineHeritages,
  saveOfflineHeritages,
  getLastSyncedTime,
};
