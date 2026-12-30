import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { formatDZD } from '../utils/orderStatus';

const SERVICE_FEE_RATE = 0.1;
const SERVICE_FEE_CAP = 250;
const DEFAULT_DELIVERY_FEE = 200;

export default function CartScreen({ navigation }) {
  const { user } = useAuth();
  const {
    restaurant,
    items,
    addItem,
    decrementItem,
    clearCart,
    subtotal,
    deliveryFee,
  } = useCart();

  const [addressLabel, setAddressLabel] = useState('Maison');
  const [landmark, setLandmark] = useState('Près du centre-ville');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const pricingBreakdown = useMemo(() => {
    const safeSubtotal = Number(subtotal) || 0;
    const rawFee = Math.round(safeSubtotal * SERVICE_FEE_RATE);
    const serviceFee = Math.min(rawFee, SERVICE_FEE_CAP);
    const safeDelivery =
      Number.isFinite(Number(deliveryFee)) && Number(deliveryFee) > 0
        ? Number(deliveryFee)
        : DEFAULT_DELIVERY_FEE;
    const totalAmount = safeSubtotal + serviceFee + safeDelivery;

    return {
      subtotal: safeSubtotal,
      serviceFee,
      deliveryFee: safeDelivery,
      totalAmount,
    };
  }, [subtotal, deliveryFee]);

  const submitOrderRequest = async () => {
    setSubmitting(true);
    try {
      const payload = {
        restaurant: restaurant._id || restaurant.id,
        items: items.map((entry) => ({
          menuItem: entry.menuItem._id || entry.menuItem.id,
          name: entry.menuItem.name,
          quantity: entry.quantity,
          price: Number(entry.menuItem.price || 0),
        })),
        pricing: {
          deliveryFee: pricingBreakdown.deliveryFee,
        },
        deliveryAddress: {
          label: addressLabel.trim() || 'Maison',
          landmark: landmark.trim(),
          location: {
            type: 'Point',
            coordinates: [7.3928, 35.7964], // ~Aïn Beïda [lng, lat]
          },
        },
        notes: notes.trim(),
        payment: { method: 'COD' },
      };

      const res = await api.post('/orders', payload);
      const createdOrder = res.data?.order || res.data?.data || res.data;
      const orderId = createdOrder?._id || createdOrder?.id;

      clearCart();
      Alert.alert(
        'Succès !',
        'Commande envoyée. La cuisine démarrera dès qu’un livreur accepte la course.',
        [
          {
            text: 'Suivre',
            onPress: () => navigation.replace('Order', { orderId, order: createdOrder }),
          },
        ]
      );
    } catch (err) {
      Alert.alert(
        'Erreur commande',
        err.response?.data?.message || err.message || 'Impossible de créer la commande.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (items.length === 0 || !restaurant) return;
    if (!landmark.trim()) {
      Alert.alert('Adresse requise', 'Veuillez indiquer un repère de livraison.');
      return;
    }

    if (!user) {
      Alert.alert(
        'Connexion requise',
        'Connectez-vous pour finaliser votre commande. Votre panier est conservé.',
        [
          { text: 'Annuler', style: 'cancel' },
          { text: 'Se connecter', onPress: () => navigation.navigate('Login') },
        ]
      );
      return;
    }

    await submitOrderRequest();
  };

  if (items.length === 0) {
    return (
      <SafeAreaView style={styles.empty}>
        <Ionicons name="cart-outline" size={48} color="#9CA3AF" />
        <Text style={styles.emptyTitle}>Votre panier est vide</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.navigate('Home')}>
          <Text style={styles.backBtnText}>Choisir un restaurant</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{restaurant?.name}</Text>
          {items.map((entry) => {
            const itemId = entry.menuItem._id || entry.menuItem.id;
            return (
              <View key={String(itemId)} style={styles.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>{entry.menuItem.name}</Text>
                  <Text style={styles.itemUnit}>
                    {formatDZD(entry.menuItem.price)} × {entry.quantity}
                  </Text>
                </View>
                <View style={styles.qtyWrap}>
                  <TouchableOpacity style={styles.qtyBtn} onPress={() => decrementItem(itemId)}>
                    <Ionicons name="remove" size={16} color="#EA580C" />
                  </TouchableOpacity>
                  <Text style={styles.qtyNum}>{entry.quantity}</Text>
                  <TouchableOpacity
                    style={[styles.qtyBtn, { backgroundColor: '#EA580C' }]}
                    onPress={() => addItem(restaurant, entry.menuItem)}
                  >
                    <Ionicons name="add" size={16} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Livraison</Text>
          <Text style={styles.label}>Libellé (ex: Maison, Bureau)</Text>
          <TextInput style={styles.input} value={addressLabel} onChangeText={setAddressLabel} />
          <Text style={styles.label}>Repère / quartier</Text>
          <TextInput style={styles.input} value={landmark} onChangeText={setLandmark} />
          <Text style={styles.label}>Note pour la cuisine / livreur (optionnel)</Text>
          <TextInput
            style={styles.input}
            value={notes}
            onChangeText={setNotes}
            placeholder="Ex: sans oignons, appeler en bas…"
          />
          <View style={styles.codBox}>
            <Ionicons name="cash-outline" size={18} color="#15803D" />
            <Text style={styles.codText}>Paiement à la livraison (Espèces)</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Facture transparente</Text>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>Sous-total (prix réel)</Text>
            <Text style={styles.sumVal}>{formatDZD(pricingBreakdown.subtotal)}</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>Frais de service (10%, max 250 دج)</Text>
            <Text style={styles.sumVal}>{formatDZD(pricingBreakdown.serviceFee)}</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>Frais de livraison</Text>
            <Text style={styles.sumVal}>{formatDZD(pricingBreakdown.deliveryFee)}</Text>
          </View>
          <View style={[styles.sumRow, styles.totalRow]}>
            <Text style={styles.totalLabel}>Total à payer</Text>
            <Text style={styles.totalVal}>{formatDZD(pricingBreakdown.totalAmount)}</Text>
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.orderBtn, submitting && { opacity: 0.7 }]}
          onPress={handlePlaceOrder}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.orderBtnText}>
              {user ? 'Commander' : 'Connexion & Commander'} • {formatDZD(pricingBreakdown.totalAmount)}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAFA' },
  content: { padding: 16, paddingBottom: 100 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FAFAFA' },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#374151', marginTop: 10 },
  backBtn: {
    marginTop: 16,
    backgroundColor: '#EA580C',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  backBtnText: { color: '#FFFFFF', fontWeight: '700' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    elevation: 1,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 12 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  itemName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  itemUnit: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  qtyWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#FFEDD5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyNum: { fontSize: 14, fontWeight: '700', minWidth: 18, textAlign: 'center' },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6, marginTop: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#FAFAFA',
  },
  codBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    backgroundColor: '#DCFCE7',
    padding: 10,
    borderRadius: 10,
  },
  codText: { color: '#15803D', fontWeight: '700', fontSize: 13 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  sumLabel: { fontSize: 13, color: '#4B5563', flex: 1, paddingRight: 8 },
  sumVal: { fontSize: 14, fontWeight: '600', color: '#111827' },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingTop: 10,
    marginTop: 4,
    marginBottom: 0,
  },
  totalLabel: { fontSize: 16, fontWeight: '800', color: '#111827' },
  totalVal: { fontSize: 17, fontWeight: '800', color: '#EA580C' },
  footer: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  orderBtn: {
    backgroundColor: '#EA580C',
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
  },
  orderBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});