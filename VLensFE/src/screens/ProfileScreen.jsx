import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
  Alert,
  Modal,
  Image,
  ActivityIndicator,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { THEME, useTheme } from '../utils/theme';
import { changeAppLanguage } from '../locales/i18n';
import appService from '../api/appService';
import { adaptHeritage, DEFAULT_HERITAGE_IMAGE } from '../utils/heritageAdapter';
import { getAutoPlayAudio, setAutoPlayAudio as saveAutoPlayAudio } from '../utils/audioSettings';

const LOGO_MARK = require('../../assets/logo-mark.png');

export default function ProfileScreen({ user, onLogout, onSelectSite }) {
  const { t, i18n } = useTranslation();
  const { theme, isDark, toggleTheme } = useTheme();
  const [showContactModal, setShowContactModal] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [savedSites, setSavedSites] = useState([]);
  const [isLoadingSaved, setIsLoadingSaved] = useState(false);
  const [removingSiteId, setRemovingSiteId] = useState(null);
  const [autoPlayAudio, setAutoPlayAudio] = useState(false);

  const savedCount = savedSites.length;

  // Khôi phục cài đặt Tự động phát Audio Guide từ AsyncStorage
  useEffect(() => {
    getAutoPlayAudio().then((enabled) => {
      setAutoPlayAudio(enabled);
    });
  }, []);

  const handleToggleAutoPlay = async (value) => {
    setAutoPlayAudio(value);
    await saveAutoPlayAudio(value);
  };

  // Tải danh sách di sản đã lưu từ backend
  const fetchBookmarks = async (showLoader = false) => {
    if (showLoader) setIsLoadingSaved(true);
    try {
      const bookmarks = await appService.getUserBookmarks();
      if (Array.isArray(bookmarks)) {
        const adapted = bookmarks.map(adaptHeritage).filter(Boolean);
        setSavedSites(adapted);
      }
    } catch (err) {
      console.log('[ProfileScreen] Chưa lấy được danh sách bookmark:', err.message);
    } finally {
      if (showLoader) setIsLoadingSaved(false);
    }
  };

  useEffect(() => {
    fetchBookmarks(false);
  }, []);

  const handleOpenSavedModal = () => {
    setShowSavedModal(true);
    fetchBookmarks(true);
  };

  const handleOpenSavedSite = (site) => {
    setShowSavedModal(false);
    onSelectSite?.(site);
  };

  const handleRemoveSavedSite = async (site) => {
    if (removingSiteId) return;
    setRemovingSiteId(site.id);
    const previousSites = savedSites;
    setSavedSites((prev) => prev.filter((item) => item.id !== site.id));
    try {
      await appService.toggleBookmark(site.id);
    } catch (err) {
      console.warn('[ProfileScreen] Lỗi bỏ lưu di sản:', err.message);
      setSavedSites(previousSites);
      Alert.alert(t('common.notice'), t('profile.removeSavedError'));
    } finally {
      setRemovingSiteId(null);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.colors.bg }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Profile Header */}
      <View style={styles.header}>
        <View style={[styles.avatarCircle, { backgroundColor: theme.colors.amber, borderColor: theme.colors.card }]}>
          <Text style={styles.avatarInitial}>
            {(user?.fullName || user?.name || 'V')[0].toUpperCase()}
          </Text>
        </View>
        <Text style={[styles.userName, { color: theme.colors.ink }]}>
          {user?.fullName || user?.name || t('profile.defaultUserName')}
        </Text>
        <Text style={[styles.userEmail, { color: theme.colors.inkMuted }]}>
          {user?.email || t('profile.noEmail')}
        </Text>
        <View style={[styles.rankBadge, { backgroundColor: theme.colors.parchment, borderColor: theme.colors.border }]}>
          <MaterialCommunityIcons name="seal" size={14} color={theme.colors.amber} />
          <Text style={[styles.rankBadgeText, { color: theme.colors.ink }]}>
            {user?.role || t('profile.defaultRole')}
          </Text>
        </View>
      </View>

      {/* Stats Counter Row: Nhấn vào để mở danh sách Di sản đã lưu */}
      <TouchableOpacity
        style={[styles.statsCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
        onPress={handleOpenSavedModal}
        activeOpacity={0.8}
      >
        <View style={styles.statCol}>
          <Ionicons name="bookmark" size={26} color={theme.colors.red} style={{ marginBottom: 4 }} />
          <Text style={[styles.statNumber, { color: theme.colors.amber }]}>{savedCount}</Text>
          <Text style={[styles.statLabel, { color: theme.colors.inkMuted }]}>{t('profile.savedCountLabel')}</Text>
          <View style={[styles.viewSavedPill, { backgroundColor: theme.colors.parchment, borderColor: theme.colors.border }]}>
            <Text style={[styles.viewSavedPillText, { color: theme.colors.amber }]}>
              {t('profile.viewSavedAction')}
            </Text>
            <Ionicons name="chevron-forward" size={14} color={theme.colors.amber} />
          </View>
        </View>
      </TouchableOpacity>

      {/* Settings Section */}
      <View style={[styles.section, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
        <Text style={[styles.sectionHeader, { color: theme.colors.inkLight }]}>{t('profile.appSettingsHeader')}</Text>

        {/* Language */}
        <TouchableOpacity
          style={[styles.settingRow, { borderBottomColor: theme.colors.border }]}
          onPress={async () => {
            const nextLang = i18n.language === 'vi' ? 'en' : (i18n.language === 'en' ? 'ja' : 'vi');
            await changeAppLanguage(nextLang);
          }}
        >
          <View style={styles.settingLeft}>
            <Ionicons name="language" size={20} color={theme.colors.amber} />
            <Text style={[styles.settingLabel, { color: theme.colors.ink }]}>{t('profile.language')}</Text>
          </View>
          <Text style={[styles.settingValue, { color: theme.colors.amber }]}>
            {i18n.language === 'ja' ? '🇯🇵 日本語' : (i18n.language === 'en' ? '🇬🇧 English' : '🇻🇳 Tiếng Việt')}
          </Text>
        </TouchableOpacity>

        {/* Dark Mode */}
        <View style={[styles.settingRow, { borderBottomColor: theme.colors.border }]}>
          <View style={styles.settingLeft}>
            <Ionicons name="moon-outline" size={20} color={theme.colors.amber} />
            <Text style={[styles.settingLabel, { color: theme.colors.ink }]}>{t('profile.darkMode')}</Text>
          </View>
          <Switch
            value={isDark}
            onValueChange={toggleTheme}
            trackColor={{ false: theme.colors.border, true: theme.colors.amber }}
            thumbColor="#FFF"
          />
        </View>

        {/* Audio auto-play */}
        <View style={[styles.settingRow, { borderBottomColor: theme.colors.border }]}>
          <View style={styles.settingLeft}>
            <Ionicons name="volume-high-outline" size={20} color={theme.colors.amber} />
            <Text style={[styles.settingLabel, { color: theme.colors.ink }]}>{t('profile.autoPlayAudio')}</Text>
          </View>
          <Switch
            value={autoPlayAudio}
            onValueChange={handleToggleAutoPlay}
            trackColor={{ false: theme.colors.border, true: theme.colors.amber }}
            thumbColor="#FFF"
          />
        </View>
      </View>

      {/* Support & About */}
      <View style={[styles.section, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
        <Text style={[styles.sectionHeader, { color: theme.colors.inkLight }]}>{t('profile.supportHeader')}</Text>

        <TouchableOpacity
          style={[styles.settingRow, { borderBottomColor: theme.colors.border }]}
          onPress={() => setShowAboutModal(true)}
        >
          <View style={styles.settingLeft}>
            <Ionicons name="information-circle-outline" size={20} color={theme.colors.inkMuted} />
            <Text style={[styles.settingLabel, { color: theme.colors.ink }]}>{t('profile.aboutProject')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={theme.colors.inkLight} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.settingRow, { borderBottomColor: theme.colors.border }]}
          onPress={() => setShowContactModal(true)}
        >
          <View style={styles.settingLeft}>
            <Ionicons name="help-buoy-outline" size={20} color={theme.colors.amber} />
            <Text style={[styles.settingLabel, { color: theme.colors.ink }]}>{t('profile.contactFeedback')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={theme.colors.inkLight} />
        </TouchableOpacity>

        {/* Logout */}
        <TouchableOpacity
          style={[styles.settingRow, { borderBottomWidth: 0 }]}
          onPress={() => setShowLogoutModal(true)}
        >
          <View style={styles.settingLeft}>
            <Ionicons name="log-out-outline" size={20} color={theme.colors.red} />
            <Text style={[styles.settingLabel, { color: theme.colors.red }]}>{t('profile.logoutBtn')}</Text>
          </View>
        </TouchableOpacity>
      </View>

      <Text style={[styles.versionFooter, { color: theme.colors.inkLight }]}>{t('profile.version')}</Text>
      <View style={{ height: 100 }} />

      {/* Saved Heritage Sites Modal */}
      <Modal
        visible={showSavedModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSavedModal(false)}
      >
        <View style={[styles.aboutBackdrop, { backgroundColor: theme.colors.overlay }]}>
          <View style={[styles.aboutModalCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
            <View style={[styles.aboutHeader, { borderBottomColor: theme.colors.border }]}>
              <View style={styles.aboutBrandRow}>
                <View style={[styles.aboutLogoBadge, { backgroundColor: theme.colors.redLight }]}>
                  <Ionicons name="bookmark" size={20} color={theme.colors.red} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={[styles.aboutTitle, { color: theme.colors.ink }]} numberOfLines={1}>
                      {t('profile.bookmarks')}
                    </Text>
                    <View style={[styles.aboutVersionPill, { backgroundColor: theme.colors.parchment, borderColor: theme.colors.border }]}>
                      <Text style={[styles.aboutVersionText, { color: theme.colors.amber }]}>{savedCount}</Text>
                    </View>
                  </View>
                  <Text style={[styles.aboutSubtitle, { color: theme.colors.inkMuted }]} numberOfLines={1}>
                    {t('profile.savedCountLabel')}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setShowSavedModal(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={22} color={theme.colors.inkMuted} />
              </TouchableOpacity>
            </View>

            {isLoadingSaved && savedSites.length === 0 ? (
              <View style={styles.savedEmptyBox}>
                <ActivityIndicator size="small" color={theme.colors.amber} />
              </View>
            ) : savedSites.length === 0 ? (
              <View style={styles.savedEmptyBox}>
                <Ionicons name="bookmark-outline" size={40} color={theme.colors.inkLight} />
                <Text style={[styles.savedEmptyTitle, { color: theme.colors.ink }]}>
                  {t('profile.emptySavedTitle')}
                </Text>
                <Text style={[styles.savedEmptyDesc, { color: theme.colors.inkMuted }]}>
                  {t('profile.emptySavedDesc')}
                </Text>
              </View>
            ) : (
              <ScrollView style={styles.aboutScroll} showsVerticalScrollIndicator={false}>
                {savedSites.map((site) => (
                  <TouchableOpacity
                    key={site.id}
                    style={[styles.savedItemCard, { backgroundColor: theme.colors.parchment, borderColor: theme.colors.border }]}
                    onPress={() => handleOpenSavedSite(site)}
                    activeOpacity={0.8}
                  >
                    <Image
                      source={{ uri: site.image || DEFAULT_HERITAGE_IMAGE }}
                      style={styles.savedItemThumb}
                      resizeMode="cover"
                    />
                    <View style={styles.savedItemInfo}>
                      <Text style={[styles.savedItemName, { color: theme.colors.ink }]} numberOfLines={1}>
                        {site.name}
                      </Text>
                      {!!(site.locationName || site.province) && (
                        <View style={styles.savedItemMetaRow}>
                          <Ionicons name="location-outline" size={12} color={theme.colors.amber} />
                          <Text style={[styles.savedItemLocation, { color: theme.colors.inkMuted }]} numberOfLines={1}>
                            {site.locationName || site.province}
                          </Text>
                        </View>
                      )}
                      {!!site.categoryLabel && (
                        <Text style={[styles.savedItemCategory, { color: theme.colors.inkLight }]} numberOfLines={1}>
                          {site.categoryLabel}
                        </Text>
                      )}
                    </View>
                    <TouchableOpacity
                      style={[styles.savedRemoveBtn, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}
                      onPress={() => handleRemoveSavedSite(site)}
                      disabled={removingSiteId === site.id}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="bookmark" size={16} color={theme.colors.red} />
                    </TouchableOpacity>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            <TouchableOpacity
              style={[styles.aboutCloseBtn, { backgroundColor: theme.colors.amber }]}
              onPress={() => setShowSavedModal(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.aboutCloseBtnText}>{t('profile.aboutCloseBtn')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Contact Support Modal */}
      <Modal
        visible={showContactModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowContactModal(false);
          setFeedbackSent(false);
        }}
      >
        <View style={[styles.aboutBackdrop, { backgroundColor: theme.colors.overlay }]}>
          <View style={[styles.aboutModalCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
            <View style={[styles.aboutHeader, { borderBottomColor: theme.colors.border }]}>
              <View style={styles.aboutBrandRow}>
                <View style={[styles.aboutLogoBadge, { backgroundColor: theme.colors.amber }]}>
                  <Ionicons name="help-buoy-outline" size={22} color="#FFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.aboutTitle, { color: theme.colors.ink }]} numberOfLines={2}>
                    {t('profile.contactModalTitle')}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setShowContactModal(false);
                  setFeedbackSent(false);
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={22} color={theme.colors.inkMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.aboutScroll} showsVerticalScrollIndicator={false}>
              <View style={[styles.aboutBlock, { backgroundColor: theme.colors.parchment, borderColor: theme.colors.border }]}>
                <Text style={[styles.aboutBlockBody, { color: theme.colors.inkMuted }]}>
                  {t('profile.contactModalDesc')}
                </Text>
              </View>

              <View style={[styles.aboutBlock, { backgroundColor: theme.colors.parchment, borderColor: theme.colors.border }]}>
                <View style={[styles.contactRow, { marginBottom: 10 }]}>
                  <View style={[styles.aboutGoalIcon, { backgroundColor: theme.colors.card, marginTop: 0 }]}>
                    <Ionicons name="call-outline" size={16} color={theme.colors.amber} />
                  </View>
                  <Text style={[styles.contactRowText, { color: theme.colors.ink, flex: 1 }]}>
                    {t('profile.hotline')}
                  </Text>
                </View>

                <View style={[styles.contactRow, { marginBottom: 10 }]}>
                  <View style={[styles.aboutGoalIcon, { backgroundColor: theme.colors.card, marginTop: 0 }]}>
                    <Ionicons name="mail-outline" size={16} color={theme.colors.red} />
                  </View>
                  <Text style={[styles.contactRowText, { color: theme.colors.ink, flex: 1 }]}>
                    Email: contact@vietlens.vn
                  </Text>
                </View>

                <View style={styles.contactRow}>
                  <View style={[styles.aboutGoalIcon, { backgroundColor: theme.colors.card, marginTop: 0 }]}>
                    <Ionicons name="location-outline" size={16} color={theme.colors.green} />
                  </View>
                  <Text style={[styles.contactRowText, { color: theme.colors.ink, flex: 1 }]}>
                    {t('profile.office')}
                  </Text>
                </View>
              </View>

              {feedbackSent && (
                <View style={[styles.aboutBlock, { backgroundColor: theme.colors.greenLight, borderColor: theme.colors.green }]}>
                  <View style={styles.aboutBlockHeader}>
                    <Ionicons name="checkmark-circle" size={18} color={theme.colors.green} />
                    <Text style={[styles.aboutBlockTitle, { color: theme.colors.green }]}>
                      {t('profile.feedbackSuccessTitle')}
                    </Text>
                  </View>
                  <Text style={[styles.aboutBlockBody, { color: theme.colors.ink }]}>
                    {t('profile.feedbackSuccessMsg')}
                  </Text>
                </View>
              )}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={[styles.logoutCancelBtn, { backgroundColor: theme.colors.parchment, borderColor: theme.colors.border }]}
                onPress={() => {
                  setShowContactModal(false);
                  setFeedbackSent(false);
                }}
                activeOpacity={0.8}
              >
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.logoutCancelText, { color: theme.colors.ink }]}>
                  {t('profile.aboutCloseBtn')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.logoutConfirmBtn, { backgroundColor: theme.colors.amber }]}
                onPress={() => setFeedbackSent(true)}
                activeOpacity={0.85}
              >
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={styles.logoutConfirmText}>
                  {t('profile.sendFeedbackBtn')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* About VietLens Project Modal */}
      <Modal
        visible={showAboutModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAboutModal(false)}
      >
        <View style={[styles.aboutBackdrop, { backgroundColor: theme.colors.overlay }]}>
          <View style={[styles.aboutModalCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
            <View style={[styles.aboutHeader, { borderBottomColor: theme.colors.border }]}>
              <View style={styles.aboutBrandRow}>
                <View style={[styles.aboutLogoBadge, styles.aboutLogoBrandBadge, { borderColor: theme.colors.border }]}>
                  <Image source={LOGO_MARK} style={styles.aboutLogoImg} resizeMode="contain" />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={[styles.aboutTitle, { color: theme.colors.ink }]}>VietLens</Text>
                    <View style={[styles.aboutVersionPill, { backgroundColor: theme.colors.parchment, borderColor: theme.colors.border }]}>
                      <Text style={[styles.aboutVersionText, { color: theme.colors.amber }]}>v1.0.0</Text>
                    </View>
                  </View>
                  <Text style={[styles.aboutSubtitle, { color: theme.colors.inkMuted }]} numberOfLines={2}>
                    {t('profile.aboutModalSubtitle')}
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setShowAboutModal(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Ionicons name="close" size={22} color={theme.colors.inkMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.aboutScroll} showsVerticalScrollIndicator={false}>
              {/* 1. Mission & Purpose */}
              <View style={[styles.aboutBlock, { backgroundColor: theme.colors.parchment, borderColor: theme.colors.border }]}>
                <View style={styles.aboutBlockHeader}>
                  <Ionicons name="compass-outline" size={18} color={theme.colors.red} />
                  <Text style={[styles.aboutBlockTitle, { color: theme.colors.ink }]}>
                    {t('profile.aboutPurposeTitle')}
                  </Text>
                </View>
                <Text style={[styles.aboutBlockBody, { color: theme.colors.inkMuted }]}>
                  {t('profile.aboutPurposeBody')}
                </Text>
              </View>

              {/* 2. Core Goals */}
              <View style={[styles.aboutBlock, { backgroundColor: theme.colors.parchment, borderColor: theme.colors.border }]}>
                <View style={styles.aboutBlockHeader}>
                  <Ionicons name="flag-outline" size={18} color={theme.colors.amber} />
                  <Text style={[styles.aboutBlockTitle, { color: theme.colors.ink }]}>
                    {t('profile.aboutGoalsTitle')}
                  </Text>
                </View>

                {[
                  { icon: 'camera-outline', title: t('profile.aboutGoal1Title'), desc: t('profile.aboutGoal1Desc') },
                  { icon: 'map-outline', title: t('profile.aboutGoal2Title'), desc: t('profile.aboutGoal2Desc') },
                  { icon: 'chatbubbles-outline', title: t('profile.aboutGoal3Title'), desc: t('profile.aboutGoal3Desc') },
                ].map((goal, idx) => (
                  <View key={idx} style={styles.aboutGoalRow}>
                    <View style={[styles.aboutGoalIcon, { backgroundColor: theme.colors.card }]}>
                      <Ionicons name={goal.icon} size={15} color={theme.colors.amber} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.aboutGoalTitle, { color: theme.colors.ink }]}>{goal.title}</Text>
                      <Text style={[styles.aboutGoalDesc, { color: theme.colors.inkMuted }]}>{goal.desc}</Text>
                    </View>
                  </View>
                ))}
              </View>

              {/* 3. Impact & Vision */}
              <View style={[styles.aboutBlock, { backgroundColor: theme.colors.parchment, borderColor: theme.colors.border, marginBottom: 4 }]}>
                <View style={styles.aboutBlockHeader}>
                  <Ionicons name="sparkles-outline" size={18} color={theme.colors.green} />
                  <Text style={[styles.aboutBlockTitle, { color: theme.colors.ink }]}>
                    {t('profile.aboutImpactTitle')}
                  </Text>
                </View>
                <Text style={[styles.aboutBlockBody, { color: theme.colors.inkMuted }]}>
                  {t('profile.aboutImpactBody')}
                </Text>
              </View>
            </ScrollView>

            <TouchableOpacity
              style={[styles.aboutCloseBtn, { backgroundColor: theme.colors.red }]}
              onPress={() => setShowAboutModal(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.aboutCloseBtnText}>{t('profile.aboutCloseBtn')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Logout Confirmation Modal */}
      <Modal
        visible={showLogoutModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLogoutModal(false)}
      >
        <View style={[styles.aboutBackdrop, { backgroundColor: theme.colors.overlay }]}>
          <View style={[styles.logoutModalCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
            <View style={[styles.logoutIconCircle, { backgroundColor: theme.colors.redLight }]}>
              <Ionicons name="log-out-outline" size={28} color={theme.colors.red} />
            </View>

            <Text style={[styles.logoutModalTitle, { color: theme.colors.ink }]}>
              {t('profile.logoutConfirmTitle')}
            </Text>
            <Text style={[styles.logoutModalMsg, { color: theme.colors.inkMuted }]}>
              {t('profile.logoutConfirmMsg')}
            </Text>

            <View style={styles.logoutActionsRow}>
              <TouchableOpacity
                style={[styles.logoutCancelBtn, { backgroundColor: theme.colors.parchment, borderColor: theme.colors.border }]}
                onPress={() => setShowLogoutModal(false)}
                activeOpacity={0.8}
              >
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.logoutCancelText, { color: theme.colors.ink }]}>
                  {t('common.cancel')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.logoutConfirmBtn, { backgroundColor: theme.colors.red }]}
                onPress={() => {
                  setShowLogoutModal(false);
                  onLogout?.();
                }}
                activeOpacity={0.85}
              >
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={styles.logoutConfirmText}>
                  {t('profile.logoutBtn')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.bg,
  },
  header: {
    alignItems: 'center',
    paddingTop: 50,
    paddingBottom: 20,
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: THEME.colors.amber,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    borderWidth: 3,
    borderColor: '#FFF',
  },
  avatarInitial: {
    fontSize: 32,
    fontWeight: '700',
    color: '#FFF',
  },
  userName: {
    fontSize: 20,
    fontWeight: '700',
    color: THEME.colors.ink,
    marginTop: 10,
  },
  userEmail: {
    fontSize: 12,
    color: THEME.colors.inkMuted,
    marginTop: 2,
  },
  rankBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.parchment,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    gap: 6,
    marginTop: 10,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  rankBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.colors.ink,
  },
  statsCard: {
    backgroundColor: '#FFF',
    marginHorizontal: 20,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    elevation: 2,
  },
  statCol: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  statNumber: {
    fontSize: 26,
    fontWeight: '800',
    color: THEME.colors.amber,
  },
  statLabel: {
    fontSize: 12,
    color: THEME.colors.inkMuted,
    marginTop: 4,
    fontWeight: '500',
  },
  section: {
    backgroundColor: '#FFF',
    marginHorizontal: 20,
    marginTop: 20,
    borderRadius: 16,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.colors.inkLight,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
    letterSpacing: 0.5,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: '#F3F4F6',
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  settingLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.colors.ink,
  },
  settingValue: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.colors.amber,
  },
  versionFooter: {
    textAlign: 'center',
    fontSize: 11,
    color: THEME.colors.inkLight,
    marginTop: 24,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    zIndex: 999,
  },
  contactModalCard: {
    width: '100%',
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 20,
    elevation: 8,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME.colors.ink,
  },
  modalDesc: {
    fontSize: 12,
    color: THEME.colors.inkMuted,
    marginTop: 6,
    lineHeight: 18,
  },
  contactInfoBox: {
    backgroundColor: THEME.colors.parchment,
    borderRadius: 14,
    padding: 12,
    marginTop: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  contactRowText: {
    fontSize: 12,
    color: THEME.colors.ink,
    fontWeight: '600',
  },
  sendFeedbackBtn: {
    backgroundColor: THEME.colors.amber,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 16,
  },
  sendFeedbackBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  aboutBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  aboutModalCard: {
    width: '100%',
    maxHeight: '82%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    elevation: 10,
  },
  aboutHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  aboutBrandRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  aboutLogoBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aboutLogoBrandBadge: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
  },
  aboutLogoImg: {
    width: 30,
    height: 30,
  },
  aboutTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  aboutVersionPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
  },
  aboutVersionText: {
    fontSize: 10,
    fontWeight: '700',
  },
  aboutSubtitle: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  aboutScroll: {
    marginTop: 12,
    marginBottom: 12,
  },
  aboutBlock: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
  },
  aboutBlockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  aboutBlockTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  aboutBlockBody: {
    fontSize: 12.5,
    lineHeight: 19,
  },
  aboutGoalRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 8,
  },
  aboutGoalIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  aboutGoalTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  aboutGoalDesc: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  aboutCloseBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  aboutCloseBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  logoutModalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    elevation: 10,
  },
  logoutIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  logoutModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
  },
  logoutModalMsg: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 18,
  },
  logoutActionsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  logoutCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutCancelText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  logoutConfirmBtn: {
    flex: 1.2,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutConfirmText: {
    color: '#FFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  viewSavedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
  },
  viewSavedPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  savedEmptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
  },
  savedEmptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 10,
    textAlign: 'center',
  },
  savedEmptyDesc: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
    textAlign: 'center',
  },
  savedItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    marginBottom: 10,
    gap: 10,
  },
  savedItemThumb: {
    width: 58,
    height: 58,
    borderRadius: 10,
    backgroundColor: '#E5E7EB',
  },
  savedItemInfo: {
    flex: 1,
    gap: 3,
  },
  savedItemName: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  savedItemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  savedItemLocation: {
    fontSize: 11.5,
    flex: 1,
  },
  savedItemCategory: {
    fontSize: 11,
    fontWeight: '500',
  },
  savedRemoveBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
