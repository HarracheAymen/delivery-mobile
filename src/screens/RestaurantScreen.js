import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../config/api';
import { useCart } from '../context/CartContext';
import { extractList, formatDZD } from '../utils/orderStatus';

const FALLBACK_BANNER =
  'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=75';

export default function RestaurantScreen({ route, navigation }) {
  const { restaurant } = route.params;
  const restaurantId = restaurant._id || restaurant.id;
  const { addItem, decrementItem, getItemQuantity, totalItems, total } = useCart();

  const [menu, setMenu] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchMenu = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      setError('');
      try {
        const res = await api.get(`/restaurants/${restaurantId}/menu`);
        setMenu(extractList(res.data, ['menu', 'items', 'menuItems']));
      } catch (err) {
        setError(
          err.response?.data?.message ||
            err.message ||
            'Impossible de charger le menu.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [restaurantId]
  );

  useEffect(() => {
    fetchMenu(false);
  }, [fetchMenu]);

  const isPartner =
    restaurant.orderMode === 'app_partner' || restaurant.mode === 'PARTNER' || restaurant.isPartner;
  const isOpen = restaurant.isOpen !== false;
  const bannerUri = restaurant.image || restaurant.coverImage || FALLBACK_BANNER;
  const landmark = restaurant.addressDetails?.streetOrLandmark || restaurant.address || 'Aïn Beïda';

  const renderItem = ({ item }) => {
    const itemId = item._id || item.id;
    const qty = getItemQuantity(itemId);
    const unavailable = item.isAvailable === false || !isOpen;

    return (
      <View style={[styles.itemCard, unavailable && { opacity: 0.6 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.itemName}>{item.name}</Text>
          {item.description ? (
            <Text style={styles.itemDesc} numberOfLines={2}>
              {item.description}
            </Text>
          ) : null}
          <View style={styles.priceRow}>
            <Text style={styles.itemPrice}>{formatDZD(item.price)}</Text>
            {item.prepTimeMinutes ? (
              <Text style={styles.prepText}>• ~{item.prepTimeMinutes} min</Text>
            ) : null}
            {item.isAvailable === false ? (
              <Text style={styles.unavailText}>Indisponible</Text>
            ) : null}
          </View>
        </View>

        {item.isAvailable !== false && (
          <View style={styles.qtyControl}>
            {qty > 0 ? (
              <>
                <TouchableOpacity style={styles.qtyBtn} onPress={() => decrementItem(itemId)}>
                  <Ionicons name="remove" size={18} color="#EA580C" />
                </TouchableOpacity>
                <Text style={styles.qtyText}>{qty}</Text>
                <TouchableOpacity
                  style={[styles.qtyBtn, styles.qtyBtnAdd]}
                  onPress={() => addItem(restaurant, item)}
                >
                  <Ionicons name="add" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity
                style={[styles.addBtn, !isOpen && { opacity: 0.5 }]}
                disabled={!isOpen}
                onPress={() => addItem(restaurant, item)}
              >
                <Text style={styles.addBtnText}>{isOpen ? '+ Ajouter' : 'Fermé'}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.bannerWrap}>
        <Image source={{ uri: bannerUri }} style={styles.bannerImage} resizeMode="cover" />
        <View style={styles.bannerScrim} />
        <View style={styles.bannerContent}>
          <View style={styles.badgesRow}>
            <View style={[styles.statusPill, isOpen ? styles.openPill : styles.closedPill]}>
              <Text style={[styles.statusPillText, !isOpen && styles.closedPillText]}>
                {isOpen ? 'Ouvert' : 'Fermé'}
              </Text>
            </View>
            {isPartner ? (
              <View style={styles.partnerPill}>
                <Text style={styles.partnerPillText}>Partenaire</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.restName}>{restaurant.name}</Text>
          <Text style={styles.restMeta}>
            {landmark} • Livraison {formatDZD(restaurant.deliveryFee ?? 200)}
          </Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#EA580C" />
        </View>
      ) : (
        <FlatList
          data={menu}
          keyExtractor={(item, idx) => String(item._id || item.id || idx)}
          renderItem={renderItem}
          contentContainerStyle={[styles.list, totalItems > 0 && { paddingBottom: 100 }]}
          ListHeaderComponent={
            error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null
          }
          ListEmptyComponent={
            !error ? (
              <View style={styles.center}>
                <Text style={{ color: '#6B7280', marginTop: 40 }}>
                  Aucun plat disponible pour ce restaurant.
                </Text>
              </View>
            ) : null
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchMenu(true)}
              colors={['#EA580C']}
            />
          }
        />
      )}

      {totalItems > 0 && (
        <TouchableOpacity style={styles.cartBar} onPress={() => navigation.navigate('Cart')}>
          <View style={styles.cartCount}>
            <Text style={styles.cartCountText}>{totalItems}</Text>
          </View>
          <Text style={styles.cartBarText}>Passer au panier</Text>
          <Text style={styles.cartBarPrice}>{formatDZD(total)}</Text>
        </TouchableOpacity>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAFA' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bannerWrap: { height: 152, width: '100%', position: 'relative', backgroundColor: '#1F2937' },
  bannerImage: { width: '100%', height: '100%' },
  bannerScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(17, 24, 39, 0.48)' },
  bannerContent: { position: 'absolute', left: 16, right: 16, bottom: 14 },
  badgesRow: { flexDirection: 'row', gap: 8, marginBottom: 6 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  openPill: { backgroundColor: '#DCFCE7' },
  closedPill: { backgroundColor: '#FEE2E2' },
  statusPillText: { fontSize: 11, fontWeight: '800', color: '#15803D' },
  closedPillText: { color: '#B91C1C' },
  partnerPill: {
    backgroundColor: 'rgba(234, 88, 12, 0.92)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  partnerPillText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  restName: { fontSize: 21, fontWeight: '800', color: '#FFFFFF' },
  restMeta: { fontSize: 12, color: '#F3F4F6', marginTop: 2 },
  list: { padding: 16 },
  itemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    elevation: 1,
  },
  itemName: { fontSize: 16, fontWeight: '700', color: '#111827' },
  itemDesc: { fontSize: 13, color: '#6B7280', marginTop: 3 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  itemPrice: { fontSize: 15, fontWeight: '800', color: '#EA580C' },
  prepText: { fontSize: 12, color: '#6B7280' },
  unavailText: { fontSize: 12, color: '#B91C1C', fontWeight: '600' },
  qtyControl: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#FFEDD5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnAdd: { backgroundColor: '#EA580C' },
  qtyText: { fontSize: 15, fontWeight: '700', color: '#111827', minWidth: 18, textAlign: 'center' },
  addBtn: {
    backgroundColor: '#FFEDD5',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnText: { color: '#EA580C', fontWeight: '700', fontSize: 13 },
  errorBox: { backgroundColor: '#FEE2E2', padding: 12, borderRadius: 10, marginBottom: 12 },
  errorText: { color: '#B91C1C', fontSize: 13 },
  cartBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 20,
    backgroundColor: '#EA580C',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 6,
  },
  cartCount: {
    backgroundColor: 'rgba(255,255,255,0.24)',
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  cartCountText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  cartBarText: { flex: 1, color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  cartBarPrice: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});