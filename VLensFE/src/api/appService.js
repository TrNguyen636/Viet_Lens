import axiosClient from './axiosClient';
import { supabase } from '../services/supabase';
import { haversineDistanceKm } from '../utils/dijkstraRouter';
import { getOfflineHeritages, saveOfflineHeritages } from '../services/offlineStorageService';
import { getCurrentAppLanguage, normalizeAppLanguage } from '../locales/i18n';

const HERITAGE_DIRECT_SELECT =
  'id, name, description, category, province, address, latitude, longitude, image_url';
const FAST_HERITAGE_TIMEOUT_MS = 4000;

/**
 * Ghép bản dịch từ bảng heritage_translations nếu ngôn ngữ hiện tại khác tiếng Việt
 */
async function applySupabaseTranslations(rows, language = null) {
  const normalized = (rows || []).map((item) => ({
    ...item,
    imageUrl: item.image_url,
  }));
  if (normalized.length === 0) return normalized;

  try {
    const lang = normalizeAppLanguage(language || getCurrentAppLanguage());
    if (lang === 'vi') return normalized;

    const { data: translations, error } = await supabase
      .from('heritage_translations')
      .select('heritage_id, name, description, category, province, address')
      .eq('language_code', lang)
      .in(
        'heritage_id',
        normalized.map((item) => item.id)
      );

    if (error || !Array.isArray(translations) || translations.length === 0) {
      return normalized;
    }

    const byHeritageId = new Map(translations.map((tr) => [tr.heritage_id, tr]));
    return normalized.map((item) => {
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
  } catch {
    return normalized;
  }
}

/**
 * Truy vấn trực tiếp bảng heritage_info trên Supabase làm dự phòng khi Backend Render đang sleep
 */
async function fetchHeritageFromSupabaseDirect({
  minLat,
  maxLat,
  minLng,
  maxLng,
  limit,
  language,
} = {}) {
  let query = supabase.from('heritage_info').select(HERITAGE_DIRECT_SELECT);

  if (minLat != null && maxLat != null && minLng != null && maxLng != null) {
    query = query
      .gte('latitude', minLat)
      .lte('latitude', maxLat)
      .gte('longitude', minLng)
      .lte('longitude', maxLng);
  }
  if (limit != null) {
    query = query.limit(limit);
  }

  const { data, error } = await query;
  if (error) throw error;
  return await applySupabaseTranslations(data, language);
}

/**
 * Service chứa toàn bộ các hàm gọi API đến Spring Boot Backend (JBE)
 */
export const appService = {
  // ============================================================
  // 1. HERITAGE APIS (Di sản văn hóa & Địa danh)
  // ============================================================

  /**
   * Lấy toàn bộ danh sách di sản văn hóa
   * Endpoint: GET /api/heritage/all
   * @param {string|null} language - Mã ngôn ngữ tùy chọn ('vi' | 'en' | 'ja')
   * @returns {Promise<Array>} List<HeritageResponseDTO>
   */
  getAllHeritage: async (language = null) => {
    const lang = normalizeAppLanguage(language || getCurrentAppLanguage());
    try {
      const data = await axiosClient.get('/api/heritage/all', {
        timeout: FAST_HERITAGE_TIMEOUT_MS,
        _skipRetry: true,
        headers: { 'Accept-Language': lang },
      });
      if (Array.isArray(data) && data.length > 0) {
        saveOfflineHeritages(data, lang).catch(() => {});
        return data;
      }
    } catch (err) {
      console.warn('[appService] /api/heritage/all fallback to Supabase:', err?.message);
    }

    try {
      const sbData = await fetchHeritageFromSupabaseDirect({ language: lang });
      if (Array.isArray(sbData) && sbData.length > 0) {
        saveOfflineHeritages(sbData, lang).catch(() => {});
        return sbData;
      }
    } catch (sbErr) {
      console.warn('[appService] fetchHeritageFromSupabaseDirect error, fallback to offlineStorage:', sbErr?.message);
    }

    // Dự phòng ngoại tuyến cấp cao nhất: AsyncStorage theo đúng ngôn ngữ / Seed Data
    return await getOfflineHeritages(lang);
  },

  /**
   * Tìm kiếm di sản theo từ khóa (tên, địa chỉ, mô tả, tỉnh thành)
   * Endpoint: GET /api/heritage/search?keyword=...
   * @param {string} keyword
   * @param {string|null} language
   * @returns {Promise<Array>} List<HeritageResponseDTO>
   */
  searchHeritage: async (keyword, language = null) => {
    const lang = normalizeAppLanguage(language || getCurrentAppLanguage());
    const q = String(keyword || '').trim().toLowerCase();
    try {
      return await axiosClient.get('/api/heritage/search', {
        params: { keyword },
        timeout: FAST_HERITAGE_TIMEOUT_MS,
        _skipRetry: true,
        headers: { 'Accept-Language': lang },
      });
    } catch (err) {
      console.warn('[appService] /api/heritage/search fallback to Supabase / Offline Storage:', err?.message);
      let all = [];
      try {
        all = await fetchHeritageFromSupabaseDirect({ language: lang });
      } catch {
        all = await getOfflineHeritages(lang);
      }
      if (!q) return all;
      return all.filter((item) =>
        [item.name, item.address, item.province, item.description, item.category].some(
          (field) => String(field || '').toLowerCase().includes(q)
        )
      );
    }
  },

  /**
   * Lấy danh sách di sản lân cận toạ độ GPS
   * Endpoint: GET /api/heritage/nearby?lat=...&lng=...&radius=...&limit=...
   * @param {number} lat - Vĩ độ
   * @param {number} lng - Kinh độ
   * @param {number} radius - Bán kính km (mặc định 15km)
   * @param {number} limit - Số lượng kết quả tối đa
   * @param {string|null} language - Mã ngôn ngữ tùy chọn
   * @returns {Promise<Array>} List<HeritageResponseDTO> có kèm trường distance
   */
  getNearbyHeritage: async (lat, lng, radius = 15.0, limit = 20, language = null) => {
    const lang = normalizeAppLanguage(language || getCurrentAppLanguage());
    try {
      return await axiosClient.get('/api/heritage/nearby', {
        params: { lat, lng, radius, limit },
        timeout: FAST_HERITAGE_TIMEOUT_MS,
        _skipRetry: true,
        headers: { 'Accept-Language': lang },
      });
    } catch (err) {
      console.warn('[appService] /api/heritage/nearby fallback to Supabase / Offline Storage:', err?.message);
      let all = [];
      try {
        all = await fetchHeritageFromSupabaseDirect({ language: lang });
      } catch {
        all = await getOfflineHeritages(lang);
      }
      return (all || [])
        .filter((item) => item.latitude != null && item.longitude != null)
        .map((item) => ({
          ...item,
          distance: haversineDistanceKm(lat, lng, item.latitude, item.longitude),
        }))
        .filter((item) => item.distance <= radius)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, limit);
    }
  },

  /**
   * Lấy danh sách di sản theo khung nhìn Bounding Box (Bước 3)
   * Endpoint: GET /api/heritage/bbox?minLat=...&minLng=...&maxLat=...&maxLng=...&limit=...
   */
  getHeritageByBBox: async (minLat, minLng, maxLat, maxLng, limit = 100, signal = null, language = null) => {
    const lang = normalizeAppLanguage(language || getCurrentAppLanguage());
    try {
      return await axiosClient.get('/api/heritage/bbox', {
        params: { minLat, minLng, maxLat, maxLng, limit },
        signal,
        timeout: FAST_HERITAGE_TIMEOUT_MS,
        _skipRetry: true,
        headers: { 'Accept-Language': lang },
      });
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.name === 'AbortError') {
        throw err;
      }
      // Dự phòng truy vấn trực tiếp từ CSDL Supabase của dự án nếu Spring Boot chưa sẵn sàng
      return await fetchHeritageFromSupabaseDirect({
        minLat: Math.min(minLat, maxLat),
        maxLat: Math.max(minLat, maxLat),
        minLng: Math.min(minLng, maxLng),
        maxLng: Math.max(minLng, maxLng),
        limit,
        language: lang,
      });
    }
  },

  /**
   * Tính toán tuyến đường nội bộ qua Backend (Bước 4: KHÔNG dùng Google Directions/Routes API)
   * Endpoint: POST /api/routes
   */
  calculateRoute: async (originLat, originLng, destLat, destLng, mode = 'driving') => {
    try {
      return await axiosClient.post(
        '/api/routes',
        {
          originLat,
          originLng,
          destLat,
          destLng,
          mode,
        },
        { timeout: 6000 }
      );
    } catch (_err) {
      // Dự phòng định tuyến OSRM nếu Backend Spring Boot chưa restart
      const osrmUrl = `https://router.project-osrm.org/route/v1/${mode}/${originLng},${originLat};${destLng},${destLat}?overview=full&geometries=geojson`;
      const res = await fetch(osrmUrl);
      const json = await res.json();
      if (json.routes && json.routes.length > 0) {
        const route = json.routes[0];
        const exactDistKm = route.distance / 1000;
        const distanceKm = Number(exactDistKm.toFixed(1));
        const speedKmh = mode === 'walking' ? 4.5 : mode === 'cycling' ? 15.0 : 35.0;
        const durationMin = Math.max(1, Math.round((exactDistKm / speedKmh) * 60));
        const points = (route.geometry?.coordinates || []).map(([lng, lat]) => ({
          latitude: lat,
          longitude: lng,
        }));
        return { distanceKm, durationMin, points };
      }
      throw new Error('Không tìm thấy tuyến đường');
    }
  },

  /**
   * Lấy chi tiết di sản theo ID (UUID)
   * Endpoint: GET /api/heritage/{id}
   * @param {string} id - UUID di sản
   * @returns {Promise<Object>} HeritageResponseDTO
   */
  getHeritageById: async (id, language = null) => {
    if (!id) return null;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(String(id))) {
      return null;
    }
    const lang = normalizeAppLanguage(language || getCurrentAppLanguage());
    try {
      const data = await axiosClient.get(`/api/heritage/${id}`, {
        timeout: FAST_HERITAGE_TIMEOUT_MS,
        _skipRetry: true,
        headers: { 'Accept-Language': lang },
      });
      if (data) return data;
    } catch (err) {
      console.warn('[appService] /api/heritage/:id fallback to Supabase / Offline Storage:', err?.message);
    }

    try {
      const { data, error } = await supabase
        .from('heritage_info')
        .select(HERITAGE_DIRECT_SELECT)
        .eq('id', id)
        .maybeSingle();
      if (!error && data) {
        const [translated] = await applySupabaseTranslations([data], lang);
        if (translated) return translated;
      }
    } catch (sbErr) {
      console.warn('[appService] getHeritageById supabase error:', sbErr?.message);
    }

    // Fallback Offline Storage
    const offlineList = await getOfflineHeritages(lang);
    return offlineList.find((item) => String(item.id) === String(id)) || null;
  },

  // ============================================================
  // 2. INTERACTIONS & BOOKMARKS (Di sản đã lưu / Yêu thích)
  // ============================================================

  /**
   * Toggle Bookmark di sản (Lưu hoặc Huỷ lưu)
   * Endpoint: POST /api/interactions/bookmark/{heritageId}
   * @param {string} heritageId
   * @returns {Promise<Object>} { bookmarked: boolean, message: string }
   */
  toggleBookmark: async (heritageId) => {
    return await axiosClient.post(`/api/interactions/bookmark/${heritageId}`);
  },

  /**
   * Lấy danh sách tất cả di sản đã lưu của người dùng hiện tại
   * Endpoint: GET /api/interactions/bookmarks
   * @returns {Promise<Array>} List<HeritageResponseDTO>
   */
  getUserBookmarks: async () => {
    return await axiosClient.get('/api/interactions/bookmarks');
  },

  // ============================================================
  // 3. GROQ AI CHATBOT (Trợ lý Di sản VietLens)
  // ============================================================

  /**
   * Gửi tin nhắn trò chuyện với Trợ lý Di sản VietLens
   * Endpoint: POST /api/ai/chat
   * @param {string} heritageId - UUID của di sản văn hóa
   * @param {string} message    - Nội dung câu hỏi từ người dùng
   * @returns {Promise<Object>} ChatResponseDTO chứa câu trả lời từ AI
   */
  sendChatMessage: async (heritageId, message) => {
    const payload = {
      heritageId,
      message,
    };
    return await axiosClient.post('/api/ai/chat', payload);
  },

  // ============================================================
  // 4. CHAT HISTORY (Lịch sử trò chuyện qua Spring Boot JBE)
  // ============================================================

  /**
   * Lấy toàn bộ danh sách phiên trò chuyện của người dùng
   * Endpoint: GET /api/chat/sessions
   * @returns {Promise<Array>} List<SessionResponseDTO>
   */
  getChatSessions: async () => {
    return await axiosClient.get('/api/chat/sessions');
  },

  /**
   * Tạo phiên trò chuyện mới
   * Endpoint: POST /api/chat/sessions
   * @param {string} title
   * @param {string|null} heritageId
   * @returns {Promise<Object>} SessionResponseDTO
   */
  createChatSession: async (title = 'Cuộc trò chuyện mới', heritageId = null) => {
    return await axiosClient.post('/api/chat/sessions', {
      title,
      heritageId,
    });
  },

  /**
   * Lấy toàn bộ tin nhắn thuộc một phiên trò chuyện
   * Endpoint: GET /api/chat/sessions/{sessionId}/messages
   * @param {string} sessionId
   * @returns {Promise<Array>} List<MessageResponseDTO>
   */
  getChatSessionMessages: async (sessionId) => {
    return await axiosClient.get(`/api/chat/sessions/${sessionId}/messages`);
  },

  /**
   * Thêm tin nhắn vào một phiên trò chuyện
   * Endpoint: POST /api/chat/sessions/{sessionId}/messages
   * @param {string} sessionId
   * @param {Object} messageData { sender, content, imageUrl, confidenceScore }
   * @returns {Promise<Object>} MessageResponseDTO
   */
  addChatMessage: async (sessionId, messageData = {}) => {
    return await axiosClient.post(`/api/chat/sessions/${sessionId}/messages`, messageData);
  },

  /**
   * Xóa một phiên trò chuyện
   * Endpoint: DELETE /api/chat/sessions/{sessionId}
   * @param {string} sessionId
   * @returns {Promise<Object>} { success: boolean, message: string }
   */
  deleteChatSession: async (sessionId) => {
    return await axiosClient.delete(`/api/chat/sessions/${sessionId}`);
  },

  // ============================================================
  // 5. USER & AUTH SYNC
  // ============================================================

  /**
   * Lấy thông tin hồ sơ của người dùng hiện tại từ Spring Boot Backend
   * Endpoint: GET /api/users/profile
   * @returns {Promise<Object>} UserResponse DTO từ backend
   */
  getUserProfile: async () => {
    return await axiosClient.get('/api/users/profile');
  },

  /**
   * Đồng bộ user từ Supabase Auth vào bảng users trong CSDL PostgreSQL của Backend
   * Endpoint: POST /api/users/sync
   * @param {Object} userData - Thông tin người dùng { fullName, avatarUrl }
   * @returns {Promise<Object>} UserResponse DTO sau khi đồng bộ
   */
  syncUserProfile: async (userData = {}) => {
    return await axiosClient.post('/api/users/sync', userData);
  },
};

export default appService;
