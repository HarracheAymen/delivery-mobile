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
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api, socket } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { extractList, formatDZD, getStatusMeta } from '../utils/orderStatus';

export default function HomeScreen({ navigation }) {
  const { user, logout } = useAuth();
  const { totalItems, total } = useCart();

  const [restaurants, setRestaurants] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setError('');

    try {
      const [restRes, ordersRes] = await Promise.allSettled([
        api.get('/restaurants'),
        api.get('/orders'),
      ]);

      if (restRes.status === 'fulfilled') {
        setRestaurants(extractList(restRes.value.data, ['restaurants']));
      } else {
        const msg =
          restRes.reason?.response?.data?.message ||
          restRes.reason?.message ||
          'Erreur lors du chargement des restaurants.';
        setError(msg);
      }

      if (ordersRes.status === 'fulfilled') {
        const allOrders = extractList(ordersRes.value.data, ['orders']);
        setRecentOrders(allOrders.slice(0, 5));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchData(false);
    }, [fetchData])
  );

  useEffect(() => {
    const handleStatusUpdate = (payload) => {
      const incoming = payload?.order || payload;
      const incomingId = incoming?._id || incoming?.id || payload?.orderId;
      if (!incomingId) return;

      setRecentOrders((prev) =>
        prev.map((ord) =>
          String(ord._id || ord.id) === String(incomingId)
            ? { ...ord, ...incoming, status: incoming.status || payload?.status || ord.status }
            : ord
        )
      );
    };

    socket.on('order:status_updated', handleStatusUpdate);
    return () => {
      socket.off('order:status_updated', handleStatusUpdate);
    };
  }, []);

  const displayName = user?.name || user?.fullName || user?.phone || 'Client';

  const renderHeader = () => (
    <View>
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.greeting}>Bonjour, {displayName}</Text>
          <Text style={styles.locationRow}>
            <Ionicons name="location-sharp" size={14} color="#15803D" /> Aïn Beïda, Oum El Bouaghi
          </Text>
        </View>
        <TouchableOpacity style={styles.opsBtn} onPress={() => navigation.navigate('Ops')}>
          <Ionicons name="speedometer-outline" size={18} color="#15803D" />
          <Text style={styles.opsBtnText}>Cuisine / Livreur</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.iconBtn} onPress={logout}>
          <Ionicons name="log-out-outline" size={20} color="#374151" />
        </TouchableOpacity>
      </View>

      {recentOrders.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Mes commandes récentes</Text>
          {recentOrders.map((ord) => {
            const ordId = ord._id || ord.id;
            const meta = getStatusMeta(ord.status);
            return (
              <TouchableOpacity
                key={String(ordId)}
                style={styles.orderRow}
                onPress={() => navigation.navigate('Order', { orderId: ordId, order: ord })}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.orderIdText}>#{String(ordId).slice(-6).toUpperCase()}</Text>
                  <Text style={styles.orderSub}>
                    {formatDZD(ord.totalAmount ?? ord.total ?? 0)}
                  </Text>
                </View>
                <View style={[styles.badge, { backgroundColor: meta.bg }]}>
                  <Text style={[styles.badgeText, { color: meta.color }]}>{ord.status}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <Text style={styles.sectionTitle}>Restaurants disponibles</Text>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={() => fetchData(true)}>
            <Text style={styles.retryText}>Réessayer</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );

  const renderRestaurant = ({ item }) => {
    const restId = item._id || item.id;
    const isPartner = item.mode === 'PARTNER' || item.isPartner;

    return (
      <TouchableOpacity
        style={styles.restCard}
        onPress={() => navigation.navigate('Restaurant', { restaurant: item })}
      >
        <View style={styles.restIcon}>
          <Ionicons name="restaurant" size={24} color="#15803D" />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.restTitleRow}>
            <Text style={styles.restName}>{item.name}</Text>
            {item.isOpen === false && (
              <Text style={styles.closedTag}>Fermé</Text>
            )}
          </View>
          <Text style={styles.restMeta} numberOfLines={1}>
            {item.address || item.category || 'Restaurant local'}
          </Text>
          <View style={styles.restTags}>
            <Text style={styles.tagText}>
              Livraison: {formatDZD(item.deliveryFee ?? 200)}
            </Text>
            {item.avgPrepTime ? (
              <Text style={styles.tagText}>• ~{item.avgPrepTime} min</Text>
            ) : null}
            {isPartner ? <Text style={styles.partnerTag}>Partenaire</Text> : null}
          </View>
        </View>
        <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#15803D" />
        <Text style={{ marginTop: 10, color: '#6B7280' }}>Chargement…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={restaurants}
        keyExtractor={(item, idx) => String(item._id || item.id || idx)}
        renderItem={renderRestaurant}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={
          !error ? (
            <View style={styles.emptyBox}>
              <Ionicons name="storefront-outline" size={38} color="#9CA3AF" />
              <Text style={styles.emptyText}>Aucun restaurant trouvé dans la base.</Text>
            </View>
          ) : null
        }
        contentContainerStyle={[styles.listContent, totalItems > 0 && { paddingBottom: 100 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchData(true)}
            colors={['#15803D']}
          />
        }
      />

      {totalItems > 0 && (
        <TouchableOpacity style={styles.cartBar} onPress={() => navigation.navigate('Cart')}>
          <View style={styles.cartCount}>
            <Text style={styles.cartCountText}>{totalItems}</Text>
          </View>
          <Text style={styles.cartBarText}>Voir le panier</Text>
          <Text style={styles.cartBarPrice}>{formatDZD(total)}</Text>
        </TouchableOpacity>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F3F4F6' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3F4F6' },
  listContent: { padding: 16, paddingBottom: 24 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 18 },
  greeting: { fontSize: 18, fontWeight: '800', color: '#111827' },
  locationRow: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  opsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  opsBtnText: { fontSize: 11, fontWeight: '700', color: '#15803D' },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 1,
  },
  section: { marginBottom: 18 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 10 },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    elevation: 1,
  },
  orderIdText: { fontSize: 14, fontWeight: '700', color: '#111827' },
  orderSub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  restCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 14,
    marginBottom: 10,
    elevation: 1,
  },
  restIcon: {
    width: 50,
    height: 50,
    borderRadius: 12,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  restTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  restName: { fontSize: 16, fontWeight: '700', color: '#111827' },
  closedTag: {
    fontSize: 11,
    color: '#B91C1C',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    fontWeight: '600',
  },
  restMeta: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  restTags: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  tagText: { fontSize: 12, color: '#374151', fontWeight: '500' },
  partnerTag: {
    fontSize: 11,
    color: '#15803D',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    fontWeight: '700',
  },
  errorBox: {
    backgroundColor: '#FEE2E2',
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  errorText: { color: '#B91C1C', fontSize: 13, flex: 1 },
  retryText: { color: '#B91C1C', fontWeight: '700', marginLeft: 10 },
  emptyBox: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { marginTop: 10, color: '#6B7280', fontSize: 14 },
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