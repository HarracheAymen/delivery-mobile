import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  I18nManager,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { api } from './src/config/api';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { CartProvider } from './src/context/CartContext';

import LoginScreen from './src/screens/LoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import RestaurantScreen from './src/screens/RestaurantScreen';
import CartScreen from './src/screens/CartScreen';
import OrderScreen from './src/screens/OrderScreen';
import OpsScreen from './src/screens/OpsScreen';
import AdminScreen from './src/screens/AdminScreen';
import RestaurantSetupScreen from './src/screens/RestaurantSetupScreen';

// Keep layout consistent (prevents Android auto-mirroring French UI on Arabic phones)
I18nManager.allowRTL(false);
I18nManager.forceRTL(false);

const Stack = createNativeStackNavigator();

const SHARED_HEADER_OPTIONS = {
  headerStyle: { backgroundColor: '#EA580C' },
  headerTintColor: '#FFFFFF',
  headerTitleStyle: { fontWeight: '700' },
  contentStyle: { backgroundColor: '#FAFAFA' },
};

function LogoutButton() {
  const { logout } = useAuth();
  return (
    <TouchableOpacity
      onPress={logout}
      style={{
        backgroundColor: 'rgba(255,255,255,0.2)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 10,
      }}
    >
      <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
        Déconnexion
      </Text>
    </TouchableOpacity>
  );
}

function ForceChangePasswordScreen() {
  const { refreshUser, logout } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    setError('');
    if (newPassword.length < 6) {
      setError(
        'Le mot de passe doit contenir au moins 6 caractères.\nيجب أن تتكون كلمة المرور من 6 أحرف أو أرقام على الأقل.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(
        'Les deux mots de passe ne correspondent pas.\nكلمتا المرور غير متطابقتين.'
      );
      return;
    }

    setSaving(true);
    try {
      await api.post('/auth/change-password', { newPassword });
      await refreshUser?.();
      Alert.alert(
        'Mot de passe mis à jour',
        'Votre nouveau mot de passe a été enregistré.\nتم حفظ كلمة المرور الجديدة بنجاح.'
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          'Impossible de modifier le mot de passe.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={pendingStyles.safe} edges={['bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={pendingStyles.card}>
            <Text style={pendingStyles.emoji}>🔐</Text>
            <Text style={pendingStyles.title}>Nouveau mot de passe</Text>
            <Text style={pendingStyles.subtitle}>
              Pour sécuriser votre compte Fort4Food, choisissez un nouveau mot de
              passe personnel avant de continuer.
            </Text>
            <Text style={pendingStyles.arHint}>
              لحماية حسابك، يرجى اختيار كلمة مرور جديدة خاصة بك (6 أحرف أو أرقام على
              الأقل) قبل المتابعة.
            </Text>

            <Text style={pendingStyles.inputLabel}>
              Nouveau mot de passe • كلمة المرور الجديدة
            </Text>
            <TextInput
              style={pendingStyles.input}
              placeholder="Minimum 6 caractères"
              secureTextEntry
              value={newPassword}
              onChangeText={(v) => {
                setNewPassword(v);
                if (error) setError('');
              }}
            />

            <Text style={pendingStyles.inputLabel}>
              Confirmer • تأكيد كلمة المرور
            </Text>
            <TextInput
              style={pendingStyles.input}
              placeholder="Répétez le mot de passe"
              secureTextEntry
              value={confirmPassword}
              onChangeText={(v) => {
                setConfirmPassword(v);
                if (error) setError('');
              }}
            />

            {error ? (
              <Text style={pendingStyles.errorText}>{error}</Text>
            ) : null}

            <TouchableOpacity
              style={[
                pendingStyles.primaryBtn,
                { marginTop: 14 },
                saving && { opacity: 0.7 },
              ]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={pendingStyles.primaryBtnText}>
                  Enregistrer le mot de passe
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={pendingStyles.secondaryBtn} onPress={logout}>
              <Text style={pendingStyles.secondaryBtnText}>Se déconnecter</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function CourierPendingScreen() {
  const { user, refreshUser, logout } = useAuth();
  const [checking, setChecking] = useState(false);

  const handleCheckStatus = async () => {
    setChecking(true);
    try {
      const fresh = await refreshUser();
      if (!fresh?.isApproved) {
        Alert.alert(
          'Toujours en attente',
          'Votre compte livreur n’a pas encore été validé par l’administrateur.\nحسابك قيد المراجعة من الإدارة، يرجى المحاولة لاحقاً.'
        );
      }
    } catch (err) {
      Alert.alert(
        'Erreur',
        err.response?.data?.message ||
          err.message ||
          'Impossible de vérifier le statut.'
      );
    } finally {
      setChecking(false);
    }
  };

  return (
    <SafeAreaView style={pendingStyles.safe} edges={['bottom']}>
      <View style={pendingStyles.card}>
        <Text style={pendingStyles.emoji}>⏳</Text>
        <Text style={pendingStyles.title}>En attente de validation</Text>
        <Text style={pendingStyles.subtitle}>
          Merci ! Votre inscription livreur Fort4Food a bien été enregistrée.
          L’administrateur doit valider votre compte avant que vous puissiez
          recevoir des courses.
        </Text>
        <Text style={pendingStyles.arHint}>
          حسابك كموصل قيد المراجعة من الإدارة، اضغط على « Actualiser le statut »
          للتحقق بعد التفعيل.
        </Text>

        <View style={pendingStyles.infoBox}>
          <Text style={pendingStyles.infoText}>
            🛵 {user?.fullName || 'Livreur'}
          </Text>
          <Text style={pendingStyles.infoText}>📞 {user?.phone || '-'}</Text>
        </View>

        <TouchableOpacity
          style={[pendingStyles.primaryBtn, checking && { opacity: 0.7 }]}
          onPress={handleCheckStatus}
          disabled={checking}
        >
          {checking ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={pendingStyles.primaryBtnText}>
              Actualiser le statut
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity style={pendingStyles.secondaryBtn} onPress={logout}>
          <Text style={pendingStyles.secondaryBtnText}>Se déconnecter</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

function RootNavigator() {
  const { user, loading } = useAuth();
  const role = user?.role;
  const isCourier = ['courier', 'driver'].includes(role);
  const isCourierApproved = user?.isApproved === true;
  const mustChangePassword = Boolean(user?.mustChangePassword);

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: '#FAFAFA',
        }}
      >
        <ActivityIndicator size="large" color="#EA580C" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={SHARED_HEADER_OPTIONS}>
        {/* 0. FORCED PASSWORD CHANGE (after Admin reset) */}
        {user && mustChangePassword ? (
          <Stack.Screen
            name="ForceChangePassword"
            component={ForceChangePasswordScreen}
            options={{
              title: 'Sécurité du compte',
              headerRight: () => <LogoutButton />,
            }}
          />
        ) : (
          <>
            {/* 1. RESTAURANT OWNER: Only shop setup + incoming commands */}
            {role === 'restaurant_owner' && (
              <>
                <Stack.Screen
                  name="RestaurantSetup"
                  component={RestaurantSetupScreen}
                  options={{ headerShown: false }}
                />
                <Stack.Screen
                  name="Ops"
                  component={OpsScreen}
                  options={{
                    title: 'Commandes',
                    headerRight: () => <LogoutButton />,
                  }}
                />
              </>
            )}

            {/* 2. COURIER / DRIVER: Pending screen until Admin approves */}
            {isCourier && !isCourierApproved && (
              <Stack.Screen
                name="CourierPending"
                component={CourierPendingScreen}
                options={{
                  title: 'Compte livreur',
                  headerRight: () => <LogoutButton />,
                }}
              />
            )}

            {isCourier && isCourierApproved && (
              <Stack.Screen
                name="Ops"
                component={OpsScreen}
                options={{
                  title: 'Offres de livraison',
                  headerRight: () => <LogoutButton />,
                }}
              />
            )}

            {/* 3. ADMIN */}
            {role === 'admin' && (
              <>
                <Stack.Screen
                  name="Admin"
                  component={AdminScreen}
                  options={{
                    title: 'Administration',
                    headerRight: () => <LogoutButton />,
                  }}
                />
                <Stack.Screen
                  name="Ops"
                  component={OpsScreen}
                  options={{
                    title: 'Cuisine & Livreur',
                    headerRight: () => <LogoutButton />,
                  }}
                />
                <Stack.Screen
                  name="Order"
                  component={OrderScreen}
                  options={{ title: 'Suivi de commande' }}
                />
                <Stack.Screen
                  name="RestaurantSetup"
                  component={RestaurantSetupScreen}
                  options={{ headerShown: false }}
                />
              </>
            )}

            {/* 4. GUEST & CUSTOMER */}
            {(!user || role === 'customer') && (
              <>
                <Stack.Screen
                  name="Home"
                  component={HomeScreen}
                  options={{ headerShown: false }}
                />
                <Stack.Screen
                  name="Restaurant"
                  component={RestaurantScreen}
                  options={({ route }) => ({
                    title: route.params?.restaurant?.name || 'Menu',
                  })}
                />
                <Stack.Screen
                  name="Cart"
                  component={CartScreen}
                  options={{ title: 'Mon Panier' }}
                />
                {user && (
                  <Stack.Screen
                    name="Order"
                    component={OrderScreen}
                    options={{ title: 'Suivi de commande' }}
                  />
                )}
                <Stack.Screen
                  name="Login"
                  component={LoginScreen}
                  options={{
                    title: 'Connexion',
                    presentation: 'modal',
                  }}
                />
              </>
            )}
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor="#FAFAFA" />
      <AuthProvider>
        <CartProvider>
          <RootNavigator />
        </CartProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const pendingStyles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FAFAFA',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: '#E4E4E7',
  },
  emoji: { fontSize: 48, textAlign: 'center', marginBottom: 12 },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#18181B',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#71717A',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 10,
  },
  arHint: {
    fontSize: 13,
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 6,
    marginTop: 8,
  },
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
  errorText: {
    color: '#B91C1C',
    backgroundColor: '#FEE2E2',
    padding: 10,
    borderRadius: 10,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 12,
  },
  infoBox: {
    backgroundColor: '#FAFAFA',
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
    gap: 6,
  },
  infoText: { fontSize: 14, fontWeight: '600', color: '#18181B' },
  primaryBtn: {
    backgroundColor: '#EA580C',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  secondaryBtn: {
    backgroundColor: '#FEE2E2',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  secondaryBtnText: { color: '#B91C1C', fontSize: 14, fontWeight: '700' },
});