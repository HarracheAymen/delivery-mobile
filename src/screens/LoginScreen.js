import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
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

  const handleSubmit = async () => {
    setError('');
    if (!phone.trim() || !password) {
      setError('Veuillez saisir votre numéro de téléphone et votre mot de passe.');
      return;
    }
    if ((mode === 'register' || mode === 'partner') && !name.trim()) {
      setError('Veuillez saisir votre nom complet.');
      return;
    }

    setSubmitting(true);
    try {
      let result;
      if (mode === 'login') {
        result = await login(phone.trim(), password);
      } else {
        const chosenRole = mode === 'partner' ? partnerRole : 'customer';
        result = await register({
          name: name.trim(),
          phone: phone.trim(),
          password,
          role: chosenRole,
        });
      }

      // App.js automatically switches stacks for restaurant_owner, courier, and admin.
      // Only close the Login modal if the user stays in the customer stack.
      const loggedRole = result?.role || result?.user?.role;
      const staysInCustomerStack =
        mode === 'register' ||
        (mode === 'login' && (!loggedRole || loggedRole === 'customer'));

      if (staysInCustomerStack && navigation.canGoBack()) {
        navigation.goBack();
      }
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Impossible de contacter le serveur.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const isPartner = mode === 'partner';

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
                name={isPartner ? 'storefront-outline' : 'rocket'}
                size={32}
                color="#FFFFFF"
              />
            </View>
            <Text style={styles.brand}>
              {isPartner ? 'Espace Partenaire' : 'QuickDelivery'}
            </Text>
            <Text style={styles.subtitle}>
              {isPartner
                ? 'Inscription Restaurant & Livreur • Aïn Beïda'
                : 'Livraison rapide • Aïn Beïda'}
            </Text>
          </View>

          <View style={styles.card}>
            {/* Customer Login / Register tabs */}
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
              /* Partner Role Cards */
              <View style={{ marginBottom: 8 }}>
                <Text style={styles.partnerHeading}>Choisissez votre activité</Text>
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
                    <Text style={styles.partnerDesc}>Gérer ma boutique & menu</Text>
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
                    <Text style={styles.partnerDesc}>Recevoir des courses</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.infoBanner}>
                  <Ionicons name="shield-checkmark-outline" size={16} color="#92400E" />
                  <Text style={styles.infoBannerText}>
                    Les comptes partenaires sont validés par l’administrateur avant activation.
                  </Text>
                </View>
              </View>
            )}

            {(mode === 'register' || isPartner) && (
              <>
                <Text style={styles.label}>Nom complet</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ex: Aymen Harrache"
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                />
              </>
            )}

            <Text style={styles.label}>Téléphone</Text>
            <TextInput
              style={styles.input}
              placeholder="0555 12 34 56"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />

            <Text style={styles.label}>Mot de passe</Text>
            <View style={styles.passwordWrap}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Votre mot de passe"
                value={password}
                onChangeText={setPassword}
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

            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={18} color="#B91C1C" />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
              onPress={handleSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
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

          {/* Bottom Switch: Customer <-> Partner */}
          {!isPartner ? (
            <TouchableOpacity
              style={styles.partnerSwitchBtn}
              onPress={() => {
                setMode('partner');
                setError('');
              }}
            >
              <Text style={styles.partnerSwitchTitle}>
                Vous avez un restaurant ou vous êtes livreur ?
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
  header: { alignItems: 'center', marginBottom: 22 },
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
    marginTop: 3,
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
  infoBannerText: { flex: 1, fontSize: 12, color: '#92400E', lineHeight: 16 },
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
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    padding: 12,
    borderRadius: 10,
    marginTop: 16,
  },
  errorText: { flex: 1, color: '#B91C1C', fontSize: 13 },
  submitBtn: {
    backgroundColor: '#EA580C',
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 20,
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
  partnerSwitchTitle: { fontSize: 13, color: '#6B7280', marginBottom: 3 },
  partnerSwitchCta: { fontSize: 15, fontWeight: '800', color: '#EA580C' },
  backToCustomerBtn: { marginTop: 18, alignItems: 'center', paddingVertical: 10 },
  backToCustomerText: { fontSize: 14, fontWeight: '700', color: '#EA580C' },
});