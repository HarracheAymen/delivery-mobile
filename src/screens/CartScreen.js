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
import * as Location from 'expo-location';
import { api } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { formatDZD } from '../utils/orderStatus';

const ORANGE = '#EA580C';
const SERVICE_FEE_RATE = 0.1;
const SERVICE_FEE_CAP = 250;
const FLAT_DELIVERY_FEE = 200;
const PLUS_CODE_REGEX = /^[A-Z0-9]{4}\+[A-Z0-9]{2,3}(\s|$)/i;

function cleanPlacePart(value) {
  const s = String(value || '').trim();
  if (!s || PLUS_CODE_REGEX.test(s)) return '';
  return s;
}

export default function CartScreen({ navigation }) {
  const { user } = useAuth();
  const {
    restaurant,
    items,
    addItem,
    decrementItem,
    clearCart,
    subtotal,
  } = useCart();

  const [addressLabel, setAddressLabel] = useState('Maison');
  const [landmark, setLandmark] = useState('');
  const [detectedCity, setDetectedCity] = useState('');
  const [coords, setCoords] = useState(null); // [longitude, latitude]
  const [locating, setLocating] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const pricingBreakdown = useMemo(() => {
    const safeSubtotal = Number(subtotal) || 0;
    const rawFee = Math.round(safeSubtotal * SERVICE_FEE_RATE);
    const serviceFee = Math.min(rawFee, SERVICE_FEE_CAP);
    const deliveryFee = FLAT_DELIVERY_FEE;
    const totalAmount = safeSubtotal + serviceFee + deliveryFee;

    return {
      subtotal: safeSubtotal,
      serviceFee,
      deliveryFee,
      totalAmount,
    };
  }, [subtotal]);

  const handleDetectGPS = async () => {
    try {
      setLocating(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'GPS désactivé',
          'Autorisez la localisation pour que le livreur trouve votre porte facilement.\nيرجى تفعيل الموقع (GPS) حتى يصل إليك الموصل بسهولة.'
        );
        return;
      }

      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const { latitude, longitude } = pos.coords;
      setCoords([longitude, latitude]);

      try {
        const places = await Location.reverseGeocodeAsync({
          latitude,
          longitude,
        });
        const place = places?.[0];
        if (place) {
          const cityPart =
            cleanPlacePart(place.city) || cleanPlacePart(place.subregion);
          if (cityPart) setDetectedCity(cityPart);

          if (!landmark.trim()) {
            const parts = [
              cleanPlacePart(place.street),
              cleanPlacePart(place.district),
              cleanPlacePart(place.name),
            ].filter((p, idx, arr) => p && arr.indexOf(p) === idx);
            if (parts.length > 0) {
              setLandmark(parts.slice(0, 2).join(', '));
            }
          }
        }
      } catch {
        // Optional reverse geocode
      }
    } catch {
      Alert.alert(
        'Position introuvable',
        'Activez le GPS de votre téléphone et réessayez.\nفعّل GPS في هاتفك ثم أعد المحاولة.'
      );
    } finally {
      setLocating(false);
    }
  };

  const submitOrderRequest = async () => {
    setSubmitting(true);
    try {
      const hasExactGps = Array.isArray(coords) && coords.length === 2;
      const fallbackCoords = Array.isArray(restaurant?.location?.coordinates)
        ? restaurant.location.coordinates
        : undefined;

      const payload = {
        restaurant: restaurant._id || restaurant.id,
        items: items.map((entry) => ({
          menuItem: entry.menuItem._id || entry.menuItem.id,
          name: entry.menuItem.name,
          quantity: entry.quantity,
          price: Number(entry.menuItem.price || 0),
        })),
        pricing: {
          deliveryFee: FLAT_DELIVERY_FEE,
        },
        deliveryAddress: {
          label: addressLabel.trim() || 'Maison',
          landmark: landmark.trim(),
          city: detectedCity || restaurant?.addressDetails?.city || '',
          isExactGps: hasExactGps,
          ...(hasExactGps || fallbackCoords
            ? {
                location: {
                  type: 'Point',
                  coordinates: hasExactGps ? coords : fallbackCoords,
                },
              }
            : {}),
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
        'Commande envoyée. La cuisine démarrera dès qu’un livreur accepte la course.\nتم إرسال طلبك بنجاح، سيبدأ التحضير فور قبول الموصل.',
        [
          {
            text: 'Suivre',
            onPress: () =>
              navigation.replace('Order', { orderId, order: createdOrder }),
          },
        ]
      );
    } catch (err) {
      Alert.alert(
        'Erreur commande',
        err.response?.data?.message ||
          err.message ||
          'Impossible de créer la commande.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (items.length === 0 || !restaurant) return;
    if (!landmark.trim()) {
      Alert.alert(
        'Adresse requise',
        'Indiquez un repère / quartier (ou utilisez le bouton GPS).\nيرجى كتابة اسم الحي أو معلم قريب منك (أو الضغط على زر GPS).'
      );
      return;
    }

    if (!user) {
      Alert.alert(
        'Connexion requise',
        'Connectez-vous pour finaliser votre commande. Votre panier est conservé.\nسجّل الدخول لإتمام الطلب، ستبقى سلتك محفوظة.',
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
        <Text style={styles.emptyAr}>
          سلتك فارغة حالياً — اختر مطعماً للطلب
        </Text>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.navigate('Home')}
        >
          <Text style={styles.backBtnText}>Choisir un restaurant</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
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
                  <TouchableOpacity
                    style={styles.qtyBtn}
                    onPress={() => decrementItem(itemId)}
                  >
                    <Ionicons name="remove" size={16} color={ORANGE} />
                  </TouchableOpacity>
                  <Text style={styles.qtyNum}>{entry.quantity}</Text>
                  <TouchableOpacity
                    style={[styles.qtyBtn, { backgroundColor: ORANGE }]}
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
          <Text style={styles.sectionTitle}>Livraison • التوصيل</Text>

          <TouchableOpacity
            style={[styles.gpsBtn, coords && styles.gpsBtnSuccess]}
            onPress={handleDetectGPS}
            disabled={locating}
          >
            {locating ? (
              <ActivityIndicator color={ORANGE} />
            ) : (
              <>
                <Ionicons
                  name={coords ? 'checkmark-circle' : 'locate'}
                  size={22}
                  color={coords ? '#15803D' : ORANGE}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.gpsTitle, coords && styles.gpsTitleSuccess]}
                  >
                    {coords
                      ? 'Position GPS exacte enregistrée'
                      : 'Utiliser ma position GPS'}
                  </Text>
                  <Text style={styles.gpsSub}>
                    {coords
                      ? `${detectedCity || 'Position capturée'} • Appuyer pour actualiser`
                      : 'Recommandé pour guider le livreur sur Maps'}
                  </Text>
                  <Text
                    style={[
                      styles.gpsAr,
                      coords && { color: '#15803D' },
                    ]}
                  >
                    {coords
                      ? 'تم تحديد موقعك بدقة • اضغط هنا للتحديث'
                      : 'اضغط هنا لتحديد موقعك بدقة حتى يجدك الموصل بسهولة'}
                  </Text>
                </View>
              </>
            )}
          </TouchableOpacity>

          <Text style={styles.label}>Libellé (ex: Maison, Bureau)</Text>
          <TextInput
            style={styles.input}
            value={addressLabel}
            onChangeText={setAddressLabel}
          />

          <Text style={styles.label}>Repère / quartier *</Text>
          <Text style={styles.arFieldHint}>
            اكتب اسم الحي أو معلم معروف قريب من منزلك
          </Text>
          <TextInput
            style={styles.input}
            value={landmark}
            onChangeText={setLandmark}
            placeholder="Ex: Cité 500 Logements, Bloc B, près de la poste..."
            placeholderTextColor="#9CA3AF"
          />

          <Text style={styles.label}>
            Note pour la cuisine / livreur (optionnel)
          </Text>
          <Text style={styles.arFieldHint}>
            أضف ملاحظة للمطبخ أو للموصل (اختياري)
          </Text>
          <TextInput
            style={styles.input}
            value={notes}
            onChangeText={setNotes}
            placeholder="Ex: sans oignons, appeler en bas…"
            placeholderTextColor="#9CA3AF"
          />

          <View style={styles.codBox}>
            <Ionicons name="cash-outline" size={18} color="#15803D" />
            <View style={{ flex: 1 }}>
              <Text style={styles.codText}>
                Paiement à la livraison (Espèces)
              </Text>
              <Text style={styles.codAr}>
                الدفع نقداً عند الاستلام • يبدأ التحضير فور قبول الموصل
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Facture transparente</Text>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>Sous-total (prix réel)</Text>
            <Text style={styles.sumVal}>
              {formatDZD(pricingBreakdown.subtotal)}
            </Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>
              Frais de service (10%, max 250 دج)
            </Text>
            <Text style={styles.sumVal}>
              {formatDZD(pricingBreakdown.serviceFee)}
            </Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>Frais de livraison</Text>
            <Text style={styles.sumVal}>
              {formatDZD(pricingBreakdown.deliveryFee)}
            </Text>
          </View>
          <View style={[styles.sumRow, styles.totalRow]}>
            <Text style={styles.totalLabel}>Total à payer</Text>
            <Text style={styles.totalVal}>
              {formatDZD(pricingBreakdown.totalAmount)}
            </Text>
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
              {user ? 'Commander' : 'Connexion & Commander'} •{' '}
              {formatDZD(pricingBreakdown.totalAmount)}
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
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#374151',
    marginTop: 10,
  },
  emptyAr: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 4,
    textAlign: 'center',
  },
  backBtn: {
    marginTop: 16,
    backgroundColor: ORANGE,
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
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 12,
  },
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
  qtyNum: {
    fontSize: 14,
    fontWeight: '700',
    minWidth: 18,
    textAlign: 'center',
  },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFF7ED',
    borderWidth: 1.5,
    borderColor: ORANGE,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  gpsBtnSuccess: {
    backgroundColor: '#F0FDF4',
    borderColor: '#16A34A',
  },
  gpsTitle: { fontSize: 14, fontWeight: '800', color: ORANGE },
  gpsTitleSuccess: { color: '#15803D' },
  gpsSub: { fontSize: 11.5, color: '#6B7280', marginTop: 2 },
  gpsAr: { fontSize: 12, color: '#9A3412', fontWeight: '600', marginTop: 3 },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 4,
    marginTop: 10,
  },
  arFieldHint: {
    fontSize: 11.5,
    color: '#6B7280',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#FAFAFA',
    color: '#111827',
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
  codAr: { color: '#166534', fontSize: 11.5, marginTop: 2 },
  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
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
  totalVal: { fontSize: 17, fontWeight: '800', color: ORANGE },
  footer: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  orderBtn: {
    backgroundColor: ORANGE,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: 'center',
  },
  orderBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});