import * as Speech from 'expo-speech';

export function normalizeTtsLanguage(lang) {
  const clean = String(lang || '').trim().toLowerCase();
  if (clean.startsWith('vi')) return 'vi';
  if (clean.startsWith('ja')) return 'ja';
  return 'en';
}

const LOCALE_MAP = {
  vi: 'vi-VN',
  en: 'en-US',
  ja: 'ja-JP',
};

let cachedVoices = null;
let lastVoicesFetchAt = 0;
const VOICES_CACHE_TTL_MS = 15000;

/**
 * Chuẩn hóa mã locale (vd: "vi_VN" -> "vi-vn")
 */
function normalizeLocale(code = '') {
  return String(code || '').trim().replace(/_/g, '-').toLowerCase();
}

/**
 * Làm sạch Markdown, emoji và ký tự đặc biệt trước khi đưa vào TTS
 * để tránh giọng đọc bị ngắt quãng hoặc đọc sai ký tự.
 */
export function cleanTextForSpeech(rawText = '', lang = 'vi') {
  const normalizedLang = normalizeTtsLanguage(lang);
  const pauseSep = normalizedLang === 'ja' ? '。' : '. ';

  return String(rawText || '')
    // Bỏ markdown link [label](url) -> label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Bỏ URL trần
    .replace(/https?:\/\/\S+/g, '')
    // Bỏ ký tự tiêu đề Markdown (### ...) và gạch đầu dòng
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    // Bỏ dấu in đậm/in nghiêng/code
    .replace(/[*_`~]/g, '')
    // Bỏ emoji & ký tự biểu tượng (✨, 🏛️, 📜, 💡, 📍...)
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
    // Chuyển xuống dòng thành ngắt câu tự nhiên
    .replace(/\n+/g, pauseSep)
    // Gom khoảng trắng thừa
    .replace(/\s{2,}/g, ' ')
    // Tránh lặp dấu chấm
    .replace(/\.{2,}/g, '.')
    .replace(/。{2,}/g, '。')
    .trim();
}

/**
 * Lấy danh sách giọng đọc TTS đã cài trên thiết bị (có cache ngắn)
 */
export async function getDeviceVoices(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && Array.isArray(cachedVoices) && now - lastVoicesFetchAt < VOICES_CACHE_TTL_MS) {
    return cachedVoices;
  }
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    if (Array.isArray(voices)) {
      cachedVoices = voices;
      lastVoicesFetchAt = now;
      return voices;
    }
  } catch (err) {
    console.warn('[ttsHelper] getAvailableVoicesAsync error:', err?.message);
  }
  return [];
}

/**
 * Tìm giọng đọc phù hợp nhất trên thiết bị cho ngôn ngữ mục tiêu ('vi' | 'en' | 'ja')
 */
export async function findBestVoice(lang = 'vi') {
  const targetLang = normalizeTtsLanguage(lang);
  const targetLocale = LOCALE_MAP[targetLang] || 'en-US';
  const targetLocaleNorm = normalizeLocale(targetLocale);

  const voices = await getDeviceVoices();
  if (!voices.length) {
    return {
      voice: null,
      targetLang,
      targetLocale,
      totalVoices: 0,
      hasMatchingVoice: false,
    };
  }

  const matching = voices.filter((v) => {
    const vLang = normalizeLocale(v.language);
    return vLang === targetLang || vLang.startsWith(`${targetLang}-`);
  });

  if (!matching.length) {
    return {
      voice: null,
      targetLang,
      targetLocale,
      totalVoices: voices.length,
      hasMatchingVoice: false,
    };
  }

  // Ưu tiên: khớp chính xác locale (vi-VN / ja-JP / en-US) -> giọng local ổn định -> Enhanced
  const scored = [...matching].sort((a, b) => {
    const score = (v) => {
      let s = 0;
      const vLang = normalizeLocale(v.language);
      const id = String(v.identifier || v.name || '').toLowerCase();
      if (vLang === targetLocaleNorm) s += 10;
      if (String(v.quality || '').toLowerCase() === 'enhanced') s += 4;
      if (id.includes('local')) s += 3;
      if (id.includes('network')) s -= 2;
      return s;
    };
    return score(b) - score(a);
  });

  return {
    voice: scored[0],
    targetLang,
    targetLocale,
    totalVoices: voices.length,
    hasMatchingVoice: true,
  };
}

/**
 * Phát Audio Guide với đúng giọng đọc đã cài trên thiết bị.
 * Nếu thiết bị chưa cài gói giọng đọc (vd: thiếu ja-JP hoặc vi-VN trên Android),
 * sẽ gọi onMissingVoice thay vì để giọng tiếng Anh đọc sai tiếng Việt / im lặng tiếng Nhật.
 */
export async function speakWithBestVoice(
  rawText,
  {
    lang = 'vi',
    rate = null,
    onStart = null,
    onDone = null,
    onStopped = null,
    onError = null,
    onMissingVoice = null,
  } = {}
) {
  const targetLang = normalizeTtsLanguage(lang);
  const cleanedText = cleanTextForSpeech(rawText, targetLang);
  if (!cleanedText) {
    return { started: false, reason: 'EMPTY_TEXT' };
  }

  const { voice, targetLocale, totalVoices, hasMatchingVoice } = await findBestVoice(targetLang);

  // Nếu thiết bị trả về danh sách giọng đọc nhưng KHÔNG có giọng cho ngôn ngữ đích
  if (totalVoices > 0 && !hasMatchingVoice) {
    console.warn(
      `[ttsHelper] Thiết bị chưa cài gói giọng đọc cho "${targetLocale}" (tổng ${totalVoices} giọng có sẵn).`
    );
    onMissingVoice?.({ lang: targetLang, locale: targetLocale });
    return { started: false, reason: 'MISSING_VOICE', locale: targetLocale };
  }

  const finalLanguage = voice?.language || targetLocale;
  const finalRate = rate ?? (targetLang === 'vi' ? 0.92 : 0.95);

  Speech.stop();

  const options = {
    language: finalLanguage,
    rate: finalRate,
    pitch: 1.0,
    onStart: () => onStart?.(),
    onDone: () => onDone?.(),
    onStopped: () => onStopped?.(),
    onError: (err) => {
      console.warn('[ttsHelper] Speech.speak error:', err);
      onError?.(err);
    },
  };

  if (voice?.identifier) {
    options.voice = voice.identifier;
  }

  Speech.speak(cleanedText, options);
  return { started: true, voice, language: finalLanguage };
}

export function stopSpeech() {
  Speech.stop();
}
