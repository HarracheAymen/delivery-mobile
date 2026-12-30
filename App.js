import React from 'react';
import { ActivityIndicator, StatusBar, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';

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
const Stack = createNativeStackNavigator();

function RootNavigator() {
  const { user, loading } = useAuth();
  const canAccessOps = ['restaurant_owner', 'courier', 'driver', 'admin'].includes(user?.role);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FAFAFA' }}>
        <ActivityIndicator size="large" color="#EA580C" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Home"
        screenOptions={{
          headerStyle: { backgroundColor: '#EA580C' },
          headerTintColor: '#FFFFFF',
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: '#FAFAFA' },
        }}
      >
        {/* Always accessible (guest-first) */}
        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="Restaurant"
          component={RestaurantScreen}
          options={({ route }) => ({ title: route.params?.restaurant?.name || 'Menu' })}
        />
        <Stack.Screen
          name="Cart"
          component={CartScreen}
          options={{ title: 'Mon Panier' }}
        />

        {/* Auth screen opened on demand (from Cart, Home, or Ops) */}
        <Stack.Screen
          name="Login"
          component={LoginScreen}
          options={{
            title: 'Connexion',
            presentation: 'modal',
          }}
        />

        {/* Authenticated screens */}
        {user && (
          <Stack.Screen
            name="Order"
            component={OrderScreen}
            options={{ title: 'Suivi de commande' }}
          />
        )}
        {canAccessOps && (
          <>
            <Stack.Screen
              name="Ops"
              component={OpsScreen}
              options={{ title: 'Cuisine & Livreur' }}
            />
            {user?.role === 'admin' && (
              <Stack.Screen
                name="Admin"
                component={AdminScreen}
                options={{ title: 'Administration' }}
              
              />
            )}

          </>
        )}
        {['restaurant_owner', 'admin'].includes(user?.role) && (
  <Stack.Screen
    name="RestaurantSetup"
    component={RestaurantSetupScreen}
    options={{ title: 'Mon Restaurant' }}
  />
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