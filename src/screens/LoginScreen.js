import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';

const SUPPORT_PHONE_LOCAL = '0559065825';
const SUPPORT_PHONE_WHATSAPP = '213559065825';

function formatCountdown(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatAuthError(err) {
  if (!err?.response) {
    if (err?.code === 'ECONNABORTED' || /timeout/i.test(err?.message || '')) {
      return 'Le serveur met trop de temps à répondre. Réessayez.\nالخادم لا يستجيب حالياً، أعد المحاولة بعد قليل.';
    }
    return 'Impossible de contacter le serveur. Vérifiez votre connexion internet.\nتعذر الاتصال بالخادم، تحقق من اتصال الإنترنت.';
  }

  const status = err.response.status;
  const data = err.response.data || {};
  const code = data.code;
  const rawMsg = String(data.message || data.error || '');

  if (code === 'ACCOUNT_LOCKED' || status === 429) {
    return '3 tentatives échouées. Compte temporairement bloqué (2 min).\nتم حظر الدخول مؤقتاً لمدة دقيقتين بعد 3 محاولات خاطئة. يمكنك استعادة كلمة المرور أدناه.';
  }

  if (code === 'USER_NOT_FOUND') {
    return 'Aucun compte trouvé avec ce numéro de téléphone.\nلا يوجد حساب مسجّل بهذا الرقم، قم بإنشاء حساب جديد.';
  }

  if (code === 'WRONG_PASSWORD') {
    const rem = Number(data.remainingAttempts);
    if (Number.isFinite(rem) && rem > 0) {
      return `Mot de passe incorrect. Il vous reste ${rem} tentative(s).\nكلمة المرور غير صحيحة، تبقّت لك ${rem} محاولة قبل الإيقاف المؤقت.`;
    }
    return 'Mot de passe incorrect. Vérifiez et réessayez.\nكلمة المرور غير صحيحة، يرجى التحقق والمحاولة مجدداً.';
  }

  if (code === 'PHONE_EXISTS') {
    return 'Ce numéro est déjà inscrit. Essayez de vous connecter.\nرقم الهاتف مسجّل مسبقاً، قم بتسجيل الدخول.';
  }

  if (code === 'ACCOUNT_DISABLED') {
    return 'Ce compte est désactivé. Contactez l’administration.\nهذا الحساب معطّل، يرجى التواصل مع الإدارة.';
  }

  if (
    status === 404 ||
    /not found|introuvable|n'existe|existe pas|no user|utilisateur/i.test(rawMsg)
  ) {
    return 'Aucun compte trouvé avec ce numéro de téléphone.\nلا يوجد حساب مسجّل بهذا الرقم، قم بإنشاء حساب جديد.';
  }

  if (status === 409 || /already|déjà|duplicate|E11000/i.test(rawMsg)) {
    return 'Ce numéro est déjà inscrit. Essayez de vous connecter.\nرقم الهاتف مسجّل مسبقاً، قم بتسجيل الدخول.';
  }

  if (/password|mot de passe/i.test(rawMsg)) {
    return 'Mot de passe incorrect. Vérifiez et réessayez.\nكلمة المرور غير صحيحة، يرجى التحقق والمحاولة مجدداً.';
  }

  if (status === 401 || /invalid credentials|identifiants/i.test(rawMsg)) {
    return 'Numéro introuvable ou mot de passe incorrect.\nرقم الهاتف غير مسجّل أو كلمة المرور غير صحيحة.';
  }

  if (status >= 500) {
    return 'Erreur temporaire du serveur. Réessayez dans un instant.\nحدث خطأ مؤقت في الخادم، أعد المحاولة بعد قليل.';
  }

  return rawMsg || 'Une erreur est survenue. Réessayez.\nحدث خطأ، يرجى المحاولة مرة أخرى.';
}

export default function LoginScreen({ navigation }) {
  const { login, register } = useAuth();

  // 'login' | 'register' | 'partner'
  const [mode, setMode] = useState('login');
  const [partnerRole, setPartnerRole] = useState('restaurant_owner'); // 'restaurant_owner' | 'courier'

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Lockout & forgot password helper state
  const [lockSeconds, setLockSeconds] = useState(0);
  const [showResetHelp, setShowResetHelp] = useState(false);

  useEffect(() => {
    if (lockSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockSeconds]);

  const openWhatsAppReset = async () => {
    const cleanPhone = phone.replace(/\s+/g, '').trim();
    const message = cleanPhone
      ? `Bonjour Fort4Food, j'ai oublié mon mot de passe. Mon numéro : ${cleanPhone}\nمرحباً، نسيت كلمة المرور لحسابي رقم: ${cleanPhone}`
      : `Bonjour Fort4Food, j'ai oublié mon mot de passe.\nمرحباً، أريد استعادة كلمة المرور لحسابي.`;

    const url = `https://wa.me/${SUPPORT_PHONE_WHATSAPP}?text=${encodeURIComponent(
      message
    )}`;

    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(
        'WhatsApp indisponible',
        `Appelez le support au ${SUPPORT_PHONE_LOCAL}.\nاتصل بالدعم على الرقم ${SUPPORT_PHONE_LOCAL}.`
      );
    }
  };

  const callSupport = async () => {
    try {
      await Linking.openURL(`tel:${SUPPORT_PHONE_LOCAL}`);
    } catch {
      Alert.alert('Support', `Numéro : ${SUPPORT_PHONE_LOCAL}`);
    }
  };

  const handleSubmit = async () => {
    if (mode === 'login' && lockSeconds > 0) return;

    setError('');
    const cleanPhone = phone.replace(/\s+/g, '').trim();
    const cleanName = name.trim();

    if (!cleanPhone || !password) {
      setError(
        'Veuillez saisir votre numéro de téléphone et votre mot de passe.\nيرجى إدخال رقم الهاتف وكلمة المرور.'
      );
      return;
    }

    if (!/^[0-9+]{9,15}$/.test(cleanPhone)) {
      setError(
        'Numéro de téléphone invalide (ex: 0555123456).\nرقم الهاتف غير صالح، يرجى إدخال رقم صحيح.'
      );
      return;
    }

    if ((mode === 'register' || mode === 'partner') && cleanName.length < 2) {
      setError('Veuillez saisir votre nom complet.\nيرجى إدخال الاسم الكامل.');
      return;
    }

    if ((mode === 'register' || mode === 'partner') && password.length < 6) {
      setError(
        'Le mot de passe doit contenir au moins 6 caractères.\nيجب أن تتكون كلمة المرور من 6 أحرف أو أرقام على الأقل.'
      );
      return;
    }

    setSubmitting(true);
    try {
      let result;
      if (mode === 'login') {
        result = await login(cleanPhone, password);
      } else {
        const chosenRole = mode === 'partner' ? partnerRole : 'customer';
        result = await register({
          name: cleanName,
          phone: cleanPhone,
          password,
          role: chosenRole,
        });
      }

      setLockSeconds(0);
      setShowResetHelp(false);

      const loggedUser = result?.user || result;
      const loggedRole = loggedUser?.role;
      const mustReset = Boolean(loggedUser?.mustChangePassword);
      const staysInCustomerStack =
        !mustReset &&
        (mode === 'register' ||
          (mode === 'login' && (!loggedRole || loggedRole === 'customer')));

      if (staysInCustomerStack && navigation.canGoBack()) {
        navigation.goBack();
      }
    } catch (err) {
      const status = err?.response?.status;
      const data = err?.response?.data || {};

      if (data.code === 'ACCOUNT_LOCKED' || status === 429) {
        const waitSecs = Number(data.retryAfterSeconds) || 120;
        setLockSeconds(waitSecs);
        setShowResetHelp(true);
      } else if (data.code === 'WRONG_PASSWORD') {
        setShowResetHelp(true);
      }

      setError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const isPartner = mode === 'partner';
  const isLocked = mode === 'login' && lockSeconds > 0;

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Brand Header */}
          <View style={styles.header}>
            <View style={styles.logoCircle}>
              <Ionicons
                name={isPartner ? 'storefront-outline' : 'fast-food-outline'}
                size={32}
                color="#FFFFFF"
              />
            </View>
            <Text style={styles.brand}>
              {isPartner ? 'Fort4Food Partenaire' : 'Fort4Food'}
            </Text>
            <Text style={styles.subtitle}>
              {isPartner
                ? 'Inscription Restaurant & Livreur'
                : 'Livraison rapide près de chez vous'}
            </Text>
            <Text style={styles.arSubHeader}>
              {isPartner
                ? 'سجّل مطعمك أو انضم كموصل معنا'
                : 'توصيل سريع لأشهى الوجبات القريبة منك'}
            </Text>
          </View>

          <View style={styles.card}>
            {!isPartner ? (
              <View style={styles.segment}>
                <TouchableOpacity
                  style={[styles.segmentBtn, mode === 'login' && styles.segmentBtnActive]}
                  onPress={() => {
                    setMode('login');
                    setError('');
                  }}
                >
                  <Text
                    style={[styles.segmentText, mode === 'login' && styles.segmentTextActive]}
                  >
                    Connexion
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.segmentBtn, mode === 'register' && styles.segmentBtnActive]}
                  onPress={() => {
                    setMode('register');
                    setError('');
                    setShowResetHelp(false);
                  }}
                >
                  <Text
                    style={[styles.segmentText, mode === 'register' && styles.segmentTextActive]}
                  >
                    Inscription
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={{ marginBottom: 8 }}>
                <Text style={styles.partnerHeading}>
                  Choisissez votre activité • اختر نشاطك
                </Text>
                <View style={styles.partnerRow}>
                  <TouchableOpacity
                    style={[
                      styles.partnerCard,
                      partnerRole === 'restaurant_owner' && styles.partnerCardActive,
                    ]}
                    onPress={() => setPartnerRole('restaurant_owner')}
                  >
                    <Text style={styles.partnerEmoji}>🏪</Text>
                    <Text
                      style={[
                        styles.partnerTitle,
                        partnerRole === 'restaurant_owner' && styles.partnerTitleActive,
                      ]}
                    >
                      Restaurant / Boutique
                    </Text>
                    <Text style={styles.partnerDesc}>إدارة مطعمك وقائمة الطعام</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.partnerCard,
                      partnerRole === 'courier' && styles.partnerCardActive,
                    ]}
                    onPress={() => setPartnerRole('courier')}
                  >
                    <Text style={styles.partnerEmoji}>🛵</Text>
                    <Text
                      style={[
                        styles.partnerTitle,
                        partnerRole === 'courier' && styles.partnerTitleActive,
                      ]}
                    >
                      Livreur
                    </Text>
                    <Text style={styles.partnerDesc}>استقبال طلبات التوصيل</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.infoBanner}>
                  <Ionicons name="shield-checkmark-outline" size={16} color="#92400E" />
                  <Text style={styles.infoBannerText}>
                    Les comptes partenaires sont validés par l’administrateur.{'\n'}
                    يتم تفعيل حسابات الشركاء من طرف الإدارة بعد المراجعة.
                  </Text>
                </View>
              </View>
            )}

            {(mode === 'register' || isPartner) && (
              <>
                <Text style={styles.label}>Nom complet • الاسم الكامل</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ex: Aymen Harrache"
                  value={name}
                  onChangeText={(v) => {
                    setName(v);
                    if (error) setError('');
                  }}
                  autoCapitalize="words"
                />
              </>
            )}

            <Text style={styles.label}>Téléphone • رقم الهاتف</Text>
            <TextInput
              style={styles.input}
              placeholder="0555 12 34 56"
              value={phone}
              onChangeText={(v) => {
                setPhone(v);
                if (error) setError('');
              }}
              keyboardType="phone-pad"
            />

            <Text style={styles.label}>Mot de passe • كلمة المرور</Text>
            <View style={styles.passwordWrap}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Votre mot de passe"
                value={password}
                onChangeText={(v) => {
                  setPassword(v);
                  if (error) setError('');
                }}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword((s) => !s)}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color="#6B7280"
                />
              </TouchableOpacity>
            </View>

            {mode === 'login' && (
              <TouchableOpacity
                style={styles.forgotLink}
                onPress={() => setShowResetHelp((prev) => !prev)}
              >
                <Text style={styles.forgotLinkText}>
                  Mot de passe oublié ? • نسيت كلمة المرور؟
                </Text>
              </TouchableOpacity>
            )}

            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={18} color="#B91C1C" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {/* Highlighted Password Reset Box (on tap or after failed attempts) */}
            {mode === 'login' && (showResetHelp || isLocked) && (
              <View style={styles.resetBox}>
                <Text style={styles.resetTitle}>
                  Réinitialiser votre mot de passe • استعادة كلمة المرور
                </Text>
                <Text style={styles.resetDesc}>
                  Contactez le support Fort4Food ({SUPPORT_PHONE_LOCAL}) pour recevoir
                  un mot de passe temporaire (Client, Restaurant ou Livreur).
                </Text>
                <Text style={styles.resetDescAr}>
                  تواصل مع إدارة Fort4Food عبر واتساب أو الهاتف للحصول على كلمة مرور
                  مؤقتة وإعادة فتح حسابك فوراً.
                </Text>

                <View style={styles.resetActions}>
                  <TouchableOpacity
                    style={styles.whatsappBtn}
                    onPress={openWhatsAppReset}
                  >
                    <Ionicons name="logo-whatsapp" size={17} color="#FFFFFF" />
                    <Text style={styles.whatsappBtnText}>WhatsApp</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.callBtn} onPress={callSupport}>
                    <Ionicons name="call-outline" size={17} color="#1D4ED8" />
                    <Text style={styles.callBtnText}>Appeler</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <TouchableOpacity
              style={[
                styles.submitBtn,
                (submitting || isLocked) && { opacity: 0.6 },
              ]}
              onPress={handleSubmit}
              disabled={submitting || isLocked}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : isLocked ? (
                <Text style={styles.submitText}>
                  Patientez {formatCountdown(lockSeconds)} • انتظر
                </Text>
              ) : (
                <Text style={styles.submitText}>
                  {mode === 'login'
                    ? 'Se connecter'
                    : isPartner
                    ? partnerRole === 'restaurant_owner'
                      ? 'Créer mon compte Boutique'
                      : 'Créer mon compte Livreur'
                    : 'Créer mon compte Client'}
                </Text>
              )}
            </TouchableOpacity>
          </View>

          {!isPartner ? (
            <TouchableOpacity
              style={styles.partnerSwitchBtn}
              onPress={() => {
                setMode('partner');
                setError('');
                setShowResetHelp(false);
              }}
            >
              <Text style={styles.partnerSwitchTitle}>
                Vous avez un restaurant ou vous êtes livreur ?
              </Text>
              <Text style={styles.partnerSwitchAr}>
                لديك مطعم أو تعمل موصل؟ سجّل كشريك من هنا
              </Text>
              <Text style={styles.partnerSwitchCta}>Devenir partenaire →</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.backToCustomerBtn}
              onPress={() => {
                setMode('login');
                setError('');
              }}
            >
              <Text style={styles.backToCustomerText}>
                ← Déjà inscrit ? Retour à la connexion
              </Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAFA' },
  container: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  header: { alignItems: 'center', marginBottom: 20 },
  logoCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EA580C',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  brand: { fontSize: 26, fontWeight: '800', color: '#111827' },
  subtitle: { fontSize: 13, color: '#6B7280', marginTop: 4 },
  arSubHeader: { fontSize: 12.5, color: '#EA580C', fontWeight: '600', marginTop: 3 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  segmentBtn: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: '#FFFFFF', elevation: 1 },
  segmentText: { fontSize: 14, fontWeight: '600', color: '#6B7280' },
  segmentTextActive: { color: '#EA580C' },
  partnerHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 10,
  },
  partnerRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  partnerCard: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    backgroundColor: '#FAFAFA',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
  },
  partnerCardActive: {
    borderColor: '#EA580C',
    backgroundColor: '#FFF7ED',
  },
  partnerEmoji: { fontSize: 26, marginBottom: 6 },
  partnerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1F2937',
    textAlign: 'center',
  },
  partnerTitleActive: { color: '#EA580C' },
  partnerDesc: {
    fontSize: 11,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 4,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    padding: 10,
    borderRadius: 10,
    marginBottom: 4,
  },
  infoBannerText: { flex: 1, fontSize: 12, color: '#92400E', lineHeight: 18 },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#111827',
    backgroundColor: '#FAFAFA',
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: '#FAFAFA',
  },
  passwordInput: { flex: 1, paddingVertical: 12, fontSize: 15, color: '#111827' },
  forgotLink: {
    alignSelf: 'flex-end',
    marginTop: 10,
    paddingVertical: 2,
  },
  forgotLinkText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#EA580C',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    padding: 12,
    borderRadius: 10,
    marginTop: 14,
  },
  errorText: { flex: 1, color: '#B91C1C', fontSize: 13, lineHeight: 18 },
  resetBox: {
    marginTop: 14,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 12,
    padding: 12,
  },
  resetTitle: { fontSize: 13, fontWeight: '800', color: '#9A3412', marginBottom: 4 },
  resetDesc: { fontSize: 12, color: '#4B5563', lineHeight: 17 },
  resetDescAr: { fontSize: 12, color: '#9A3412', marginTop: 4, lineHeight: 18 },
  resetActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  whatsappBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#16A34A',
    paddingVertical: 10,
    borderRadius: 10,
  },
  whatsappBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  callBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingVertical: 10,
    borderRadius: 10,
  },
  callBtnText: { color: '#1D4ED8', fontSize: 13, fontWeight: '700' },
  submitBtn: {
    backgroundColor: '#EA580C',
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 18,
  },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  partnerSwitchBtn: {
    marginTop: 18,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  partnerSwitchTitle: { fontSize: 13, color: '#6B7280', marginBottom: 2 },
  partnerSwitchAr: { fontSize: 12, color: '#78716C', marginBottom: 4 },
  partnerSwitchCta: { fontSize: 15, fontWeight: '800', color: '#EA580C' },
  backToCustomerBtn: { marginTop: 18, alignItems: 'center', paddingVertical: 10 },
  backToCustomerText: { fontSize: 14, fontWeight: '700', color: '#EA580C' },
});