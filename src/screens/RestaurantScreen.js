import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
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

  const renderItem = ({ item }) => {
    const itemId = item._id || item.id;
    const qty = getItemQuantity(itemId);
    const unavailable = item.isAvailable === false;

    return (
      <View style={[styles.itemCard, unavailable && { opacity: 0.55 }]}>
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
            {unavailable ? <Text style={styles.unavailText}>Indisponible</Text> : null}
          </View>
        </View>

        {!unavailable && (
          <View style={styles.qtyControl}>
            {qty > 0 ? (
              <>
                <TouchableOpacity style={styles.qtyBtn} onPress={() => decrementItem(itemId)}>
                  <Ionicons name="remove" size={18} color="#15803D" />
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
                style={styles.addBtn}
                onPress={() => addItem(restaurant, item)}
              >
                <Text style={styles.addBtnText}>+ Ajouter</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.banner}>
        <Text style={styles.restName}>{restaurant.name}</Text>
        <Text style={styles.restMeta}>
          {restaurant.address || 'Aïn Beïda'} • Livraison {formatDZD(restaurant.deliveryFee ?? 200)}
        </Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#15803D" />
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
              colors={['#15803D']}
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
  safe: { flex: 1, backgroundColor: '#F3F4F6' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  banner: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  restName: { fontSize: 20, fontWeight: '800', color: '#111827' },
  restMeta: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  list: { padding: 16 },
  itemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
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
  itemPrice: { fontSize: 15, fontWeight: '800', color: '#15803D' },
  prepText: { fontSize: 12, color: '#6B7280' },
  unavailText: { fontSize: 12, color: '#B91C1C', fontWeight: '600' },
  qtyControl: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnAdd: { backgroundColor: '#15803D' },
  qtyText: { fontSize: 15, fontWeight: '700', color: '#111827', minWidth: 18, textAlign: 'center' },
  addBtn: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnText: { color: '#15803D', fontWeight: '700', fontSize: 13 },
  errorBox: { backgroundColor: '#FEE2E2', padding: 12, borderRadius: 10, marginBottom: 12 },
  errorText: { color: '#B91C1C', fontSize: 13 },
  cartBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 20,
    backgroundColor: '#15803D',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 5,
  },
  cartCount: {
    backgroundColor: 'rgba(255,255,255,0.22)',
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