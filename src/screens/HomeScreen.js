import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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

const CATEGORIES = ['Tout', 'Tacos', 'Pizza', 'Burger', 'Grillades', 'Ouvert'];

const FALLBACK_FOOD_IMAGES = [
  'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=75',
  'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=900&q=75',
  'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=75',
];

export default function HomeScreen({ navigation }) {
  const { user, logout } = useAuth();
  const { totalItems, total } = useCart();

  const [restaurants, setRestaurants] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('Tout');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const canAccessOps = ['restaurant_owner', 'courier', 'driver', 'admin'].includes(user?.role);

  const fetchData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      setError('');

      try {
        const requests = [api.get('/restaurants')];
        if (user) {
          requests.push(api.get('/orders'));
        }

        const results = await Promise.allSettled(requests);
        const restRes = results[0];
        const ordersRes = user ? results[1] : null;

        if (restRes.status === 'fulfilled') {
          setRestaurants(extractList(restRes.value.data, ['restaurants']));
        } else {
          const msg =
            restRes.reason?.response?.data?.message ||
            restRes.reason?.message ||
            'Erreur lors du chargement des restaurants.';
          setError(msg);
        }

        if (ordersRes?.status === 'fulfilled') {
          const allOrders = extractList(ordersRes.value.data, ['orders']);
          setRecentOrders(allOrders.slice(0, 5));
        } else if (!user) {
          setRecentOrders([]);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user]
  );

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

  const filteredRestaurants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return restaurants.filter((item) => {
      const cats = Array.isArray(item.categories) ? item.categories : [];
      const catText = `${item.category || ''} ${cats.join(' ')}`.toLowerCase();

      if (selectedCategory === 'Ouvert' && item.isOpen === false) return false;
      if (
        selectedCategory !== 'Tout' &&
        selectedCategory !== 'Ouvert' &&
        !catText.includes(selectedCategory.toLowerCase())
      ) {
        return false;
      }

      if (!q) return true;
      const haystack = `${item.name || ''} ${item.addressDetails?.streetOrLandmark || ''} ${
        item.address || ''
      } ${catText}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [restaurants, selectedCategory, searchQuery]);

const handleOpsPress = () => {
  if (!user) {
    navigation.navigate('Login');
    return;
  }
  if (user.role === 'admin') {
    navigation.navigate('Admin');
    return;
  }
  if (canAccessOps) {
    navigation.navigate('Ops');
  } else {
    navigation.navigate('Cart');
  }
  if (user.role === 'restaurant_owner') {
  navigation.navigate('RestaurantSetup');
  return;
}
};
  const displayName = user ? user?.name || user?.fullName || user?.phone || 'Client' : 'Invité';
  const opsLabel =
    user?.role === 'restaurant_owner'
      ? 'Cuisine'
      : user?.role === 'courier' || user?.role === 'driver'
      ? 'Livreur'
      : user?.role === 'admin'
      ? 'Admin'
      : user
      ? 'Espace'
      : 'Connexion';

  const renderHeader = () => (
    <View>
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.greeting}>Bonjour, {displayName}</Text>
          <Text style={styles.locationRow}>
            <Ionicons name="location-sharp" size={14} color="#EA580C" /> Aïn Beïda • Prix réels + 200 دج livraison
          </Text>
        </View>
        <TouchableOpacity style={styles.opsBtn} onPress={handleOpsPress}>
          <Ionicons
            name={user ? 'speedometer-outline' : 'log-in-outline'}
            size={18}
            color="#EA580C"
          />
          <Text style={styles.opsBtnText}>{opsLabel}</Text>
        </TouchableOpacity>
        {user ? (
          <TouchableOpacity style={styles.iconBtn} onPress={logout}>
            <Ionicons name="log-out-outline" size={20} color="#374151" />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={19} color="#9CA3AF" />
        <TextInput
          style={styles.searchInput}
          placeholder="Envie de tacos, pizza, burger..."
          placeholderTextColor="#9CA3AF"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery ? (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={18} color="#9CA3AF" />
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
      >
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <TouchableOpacity
              key={cat}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setSelectedCategory(cat)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {user && recentOrders.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Mes commandes récentes</Text>
          {recentOrders.map((ord) => {
            const ordId = ord._id || ord.id;
            const meta = getStatusMeta(ord.status);
            const amount = ord.pricing?.totalAmount ?? ord.totalAmount ?? ord.total ?? 0;
            return (
              <TouchableOpacity
                key={String(ordId)}
                style={styles.orderRow}
                onPress={() => navigation.navigate('Order', { orderId: ordId, order: ord })}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.orderIdText}>#{String(ordId).slice(-6).toUpperCase()}</Text>
                  <Text style={styles.orderSub}>{formatDZD(amount)}</Text>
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

      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>À goûter aujourd’hui</Text>
        <Text style={styles.countLabel}>{filteredRestaurants.length} adresses</Text>
      </View>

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

  const renderRestaurant = ({ item, index }) => {
    const isPartner = item.orderMode === 'app_partner' || item.mode === 'PARTNER' || item.isPartner;
    const isOpen = item.isOpen !== false;
    const imageUrl =
      item.image || item.coverImage || FALLBACK_FOOD_IMAGES[index % FALLBACK_FOOD_IMAGES.length];
    const prepTime = item.prepTimeAverage ?? item.avgPrepTime;
    const landmark = item.addressDetails?.streetOrLandmark || item.address || 'Aïn Beïda';

    return (
      <TouchableOpacity
        style={styles.restCard}
        activeOpacity={0.9}
        onPress={() => navigation.navigate('Restaurant', { restaurant: item })}
      >
        <View style={styles.coverWrap}>
          <Image source={{ uri: imageUrl }} style={styles.coverImage} resizeMode="cover" />
          <View style={styles.coverScrim} />
          <View style={styles.coverTopRow}>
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
          <View style={styles.coverBottom}>
            <Text style={styles.restNameHero} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={styles.restMetaHero} numberOfLines={1}>
              {landmark}
            </Text>
          </View>
        </View>

        <View style={styles.cardFooter}>
          <View style={styles.footerItem}>
            <Ionicons name="bicycle-outline" size={16} color="#EA580C" />
            <Text style={styles.footerText}>Livraison {formatDZD(item.deliveryFee ?? 200)}</Text>
          </View>
          {prepTime ? (
            <View style={styles.footerItem}>
              <Ionicons name="time-outline" size={16} color="#6B7280" />
              <Text style={styles.footerMuted}>~{prepTime} min</Text>
            </View>
          ) : null}
          <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#EA580C" />
        <Text style={{ marginTop: 10, color: '#6B7280' }}>Préparation du menu…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={filteredRestaurants}
        keyExtractor={(item, idx) => String(item._id || item.id || idx)}
        renderItem={renderRestaurant}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={
          !error ? (
            <View style={styles.emptyBox}>
              <Ionicons name="storefront-outline" size={38} color="#9CA3AF" />
              <Text style={styles.emptyText}>Aucun restaurant ne correspond à ce filtre.</Text>
            </View>
          ) : null
        }
        contentContainerStyle={[styles.listContent, totalItems > 0 && { paddingBottom: 100 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchData(true)}
            colors={['#EA580C']}
          />
        }
      />

      {totalItems > 0 && (
        <TouchableOpacity style={styles.cartBar} onPress={() => navigation.navigate('Cart')}>
          <View style={styles.cartCount}>
            <Text style={styles.cartCountText}>{totalItems}</Text>
          </View>
          <Text style={styles.cartBarText}>Voir la facture</Text>
          <Text style={styles.cartBarPrice}>{formatDZD(total)}</Text>
        </TouchableOpacity>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAFA' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FAFAFA' },
  listContent: { padding: 16, paddingBottom: 24 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  greeting: { fontSize: 19, fontWeight: '800', color: '#111827' },
  locationRow: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  opsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFEDD5',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  opsBtnText: { fontSize: 12, fontWeight: '700', color: '#EA580C' },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#111827' },
  chipsRow: { gap: 8, paddingBottom: 14 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  chipActive: { backgroundColor: '#EA580C', borderColor: '#EA580C' },
  chipText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  chipTextActive: { color: '#FFFFFF' },
  section: { marginBottom: 16 },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 10 },
  countLabel: { fontSize: 12, color: '#6B7280', fontWeight: '600' },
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
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    marginBottom: 14,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  coverWrap: { height: 176, width: '100%', position: 'relative', backgroundColor: '#1F2937' },
  coverImage: { width: '100%', height: '100%' },
  coverScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(17, 24, 39, 0.35)',
  },
  coverTopRow: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  openPill: { backgroundColor: '#DCFCE7' },
  closedPill: { backgroundColor: '#FEE2E2' },
  statusPillText: { fontSize: 11, fontWeight: '800', color: '#15803D' },
  closedPillText: { color: '#B91C1C' },
  partnerPill: {
    backgroundColor: 'rgba(234, 88, 12, 0.92)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  partnerPillText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  coverBottom: { position: 'absolute', left: 14, right: 14, bottom: 12 },
  restNameHero: { fontSize: 19, fontWeight: '800', color: '#FFFFFF' },
  restMetaHero: { fontSize: 12, color: '#F3F4F6', marginTop: 2 },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  footerItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  footerText: { fontSize: 13, fontWeight: '700', color: '#111827' },
  footerMuted: { fontSize: 13, color: '#6B7280', fontWeight: '500' },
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