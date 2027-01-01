import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import * as Location from 'expo-location';
import { api, socket } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { extractList, formatDZD, getStatusMeta } from '../utils/orderStatus';

const ORANGE = '#EA580C';
const SHOW_FILTERS_MIN_RESTAURANTS = 15;
const DEFAULT_RADIUS_KM = 10;
const FLAT_DELIVERY_FEE = 200;
const PLUS_CODE_REGEX = /^[A-Z0-9]{4}\+[A-Z0-9]{2,3}(\s|$)/i;

const CATEGORIES = ['Tout', 'Tacos', 'Pizza', 'Burger', 'Grillades', 'Ouvert'];

const FALLBACK_FOOD_IMAGES = [
  'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=75',
  'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=900&q=75',
  'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=75',
];

function cleanPlacePart(value) {
  const s = String(value || '').trim();
  if (!s || PLUS_CODE_REGEX.test(s)) return '';
  return s;
}

function haversineKm(coordsA, coordsB) {
  if (!Array.isArray(coordsA) || !Array.isArray(coordsB)) return null;
  if (coordsA.length !== 2 || coordsB.length !== 2) return null;
  const [lng1, lat1] = coordsA.map(Number);
  const [lng2, lat2] = coordsB.map(Number);
  if (![lng1, lat1, lng2, lat2].every(Number.isFinite)) return null;
  if ((lng1 === 0 && lat1 === 0) || (lng2 === 0 && lat2 === 0)) return null;

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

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

  // Dynamic GPS city state
  const [userCoords, setUserCoords] = useState(null); // [lng, lat]
  const [detectedCity, setDetectedCity] = useState('');
  const [locating, setLocating] = useState(false);
  const [browseAllCities, setBrowseAllCities] = useState(false);
  const initialLoadedRef = useRef(false);

  const canAccessOps = ['restaurant_owner', 'courier', 'driver', 'admin'].includes(
    user?.role
  );
  const showFilters = restaurants.length >= SHOW_FILTERS_MIN_RESTAURANTS;

  const detectLocation = useCallback(async () => {
    try {
      setLocating(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setUserCoords(null);
        setDetectedCity('');
        return null;
      }

      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const nextCoords = [pos.coords.longitude, pos.coords.latitude];
      setUserCoords(nextCoords);
      setBrowseAllCities(false);

      try {
        const places = await Location.reverseGeocodeAsync({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        const place = places?.[0];
        if (place) {
          const cityLabel =
            cleanPlacePart(place.city) ||
            cleanPlacePart(place.subregion) ||
            cleanPlacePart(place.region);
          setDetectedCity(cityLabel);
        }
      } catch {
        // Optional reverse geocode
      }

      return nextCoords;
    } catch {
      return null;
    } finally {
      setLocating(false);
    }
  }, []);

  const fetchData = useCallback(
    async (isRefresh = false, overrideCoords = undefined, forceAll = browseAllCities) => {
      if (isRefresh) setRefreshing(true);
      setError('');

      try {
        const activeCoords =
          overrideCoords !== undefined ? overrideCoords : userCoords;

        const restUrl =
          !forceAll && Array.isArray(activeCoords) && activeCoords.length === 2
            ? `/restaurants?lat=${activeCoords[1]}&lng=${activeCoords[0]}&radiusKm=${DEFAULT_RADIUS_KM}`
            : '/restaurants';

        const requests = [api.get(restUrl)];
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
        initialLoadedRef.current = true;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, userCoords, browseAllCities]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      const detected = await detectLocation();
      if (active) {
        await fetchData(false, detected, false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (initialLoadedRef.current) {
        fetchData(false);
      }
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
            ? {
                ...ord,
                ...incoming,
                status: incoming.status || payload?.status || ord.status,
              }
            : ord
        )
      );
    };

    socket.on('order:status_updated', handleStatusUpdate);
    return () => {
      socket.off('order:status_updated', handleStatusUpdate);
    };
  }, []);

  const enrichedRestaurants = useMemo(() => {
    return restaurants.map((item) => {
      const backendDist = Number(item.distanceKm);
      const localDist =
        userCoords && item.location?.coordinates
          ? haversineKm(userCoords, item.location.coordinates)
          : null;
      const distanceKm = Number.isFinite(backendDist) ? backendDist : localDist;

      return {
        ...item,
        distanceKm,
      };
    });
  }, [restaurants, userCoords]);

  const filteredRestaurants = useMemo(() => {
    const q = showFilters ? searchQuery.trim().toLowerCase() : '';
    const activeCat = showFilters ? selectedCategory : 'Tout';

    const list = enrichedRestaurants.filter((item) => {
      const cats = Array.isArray(item.categories) ? item.categories : [];
      const catText = `${item.category || ''} ${cats.join(' ')}`.toLowerCase();

      if (activeCat === 'Ouvert' && item.isOpen === false) return false;
      if (
        activeCat !== 'Tout' &&
        activeCat !== 'Ouvert' &&
        !catText.includes(activeCat.toLowerCase())
      ) {
        return false;
      }

      if (!q) return true;
      const haystack = `${item.name || ''} ${
        item.addressDetails?.streetOrLandmark || ''
      } ${item.addressDetails?.city || ''} ${item.address || ''} ${catText}`.toLowerCase();
      return haystack.includes(q);
    });

    return [...list].sort((a, b) => {
      const aOpen = a.isOpen !== false ? 1 : 0;
      const bOpen = b.isOpen !== false ? 1 : 0;
      if (aOpen !== bOpen) return bOpen - aOpen;
      const aDist = a.distanceKm ?? 9999;
      const bDist = b.distanceKm ?? 9999;
      return aDist - bDist;
    });
  }, [enrichedRestaurants, selectedCategory, searchQuery, showFilters]);

  const handleActionPress = () => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    if (user.role === 'admin') {
      navigation.navigate('Admin');
      return;
    }
    if (user.role === 'restaurant_owner') {
      navigation.navigate('RestaurantSetup');
      return;
    }
    if (canAccessOps) {
      navigation.navigate('Ops');
      return;
    }
    navigation.navigate('Cart');
  };

  const handleRefreshLocation = async () => {
    const freshCoords = await detectLocation();
    await fetchData(true, freshCoords, false);
  };

  const handleBrowseAll = async () => {
    setBrowseAllCities(true);
    await fetchData(true, null, true);
  };

  const displayName = user
    ? user?.name || user?.fullName || user?.phone || 'Client'
    : 'Invité';

  const locationLabel = locating
    ? 'Détection de votre ville…'
    : browseAllCities
    ? 'Toutes les villes • Appuyer pour GPS'
    : detectedCity
    ? `${detectedCity} • Prix réels + 200 دج livraison`
    : userCoords
    ? 'Autour de vous • Prix réels + 200 دج livraison'
    : 'Appuyer pour détecter votre ville (GPS)';

  const locationArHint = locating
    ? 'جاري تحديد موقعك عبر GPS…'
    : !userCoords && !browseAllCities
    ? 'فعّل GPS لإظهار المطاعم القريبة منك'
    : 'اضغط هنا لتحديث موقعك عبر GPS';

  const actionLabel = !user
    ? 'Connexion'
    : user.role === 'restaurant_owner'
    ? 'Ma boutique'
    : user.role === 'courier' || user.role === 'driver'
    ? 'Livreur'
    : user.role === 'admin'
    ? 'Admin'
    : 'Panier';

  const actionIcon = !user
    ? 'log-in-outline'
    : canAccessOps
    ? 'speedometer-outline'
    : 'cart-outline';

  const renderHeader = () => (
    <View>
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.greeting} numberOfLines={1}>
            Fort4Food • {displayName}
          </Text>
          <TouchableOpacity
            style={styles.locationBtn}
            onPress={handleRefreshLocation}
            activeOpacity={0.7}
          >
            <Ionicons name="location-sharp" size={14} color={ORANGE} />
            <Text style={styles.locationRow} numberOfLines={1}>
              {locationLabel}
            </Text>
          </TouchableOpacity>
          <Text style={styles.arLocationHint} numberOfLines={1}>
            {locationArHint}
          </Text>
        </View>

        <TouchableOpacity style={styles.opsBtn} onPress={handleActionPress}>
          <Ionicons name={actionIcon} size={17} color={ORANGE} />
          <Text style={styles.opsBtnText}>{actionLabel}</Text>
        </TouchableOpacity>

        {user ? (
          <TouchableOpacity style={styles.iconBtn} onPress={logout}>
            <Ionicons name="log-out-outline" size={20} color="#374151" />
          </TouchableOpacity>
        ) : null}
      </View>

      {showFilters && (
        <>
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
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </>
      )}

      {user && recentOrders.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Mes commandes récentes</Text>
          {recentOrders.map((ord) => {
            const ordId = ord._id || ord.id;
            const meta = getStatusMeta(ord.status);
            const amount =
              ord.pricing?.totalAmount ?? ord.totalAmount ?? ord.total ?? 0;
            return (
              <TouchableOpacity
                key={String(ordId)}
                style={styles.orderRow}
                onPress={() =>
                  navigation.navigate('Order', { orderId: ordId, order: ord })
                }
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.orderIdText}>
                    #{String(ordId).slice(-6).toUpperCase()}
                    {ord.restaurant?.name ? ` • ${ord.restaurant.name}` : ''}
                  </Text>
                  <Text style={styles.orderSub}>{formatDZD(amount)}</Text>
                </View>
                <View style={[styles.badge, { backgroundColor: meta.bg }]}>
                  <Text style={[styles.badgeText, { color: meta.color }]}>
                    {meta.label}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>
          {detectedCity && !browseAllCities
            ? `Près de vous à ${detectedCity}`
            : 'À goûter aujourd’hui'}
        </Text>
        <Text style={styles.countLabel}>
          {filteredRestaurants.length}{' '}
          {filteredRestaurants.length > 1 ? 'adresses' : 'adresse'}
        </Text>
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
    const isPartner =
      item.orderMode === 'app_partner' ||
      item.mode === 'PARTNER' ||
      item.isPartner;
    const isOpen = item.isOpen !== false;
    const nextOpeningLabel =
      item.nextOpenTime || item.openingHours || 'Ouvre bientôt';
    const imageUrl =
      item.coverImage ||
      item.image ||
      FALLBACK_FOOD_IMAGES[index % FALLBACK_FOOD_IMAGES.length];
    const prepTime = item.prepTimeAverage ?? item.avgPrepTime;
    const landmark = [
      item.addressDetails?.streetOrLandmark || item.address,
      item.addressDetails?.city,
    ]
      .filter(Boolean)
      .join(' • ');

    return (
      <TouchableOpacity
        style={[styles.restCard, !isOpen && styles.restCardClosed]}
        activeOpacity={0.9}
        onPress={() =>
          navigation.navigate('Restaurant', {
            restaurant: {
              ...item,
              deliveryFee: FLAT_DELIVERY_FEE,
            },
          })
        }
      >
        <View style={styles.coverWrap}>
          <Image
            source={{ uri: imageUrl }}
            style={[styles.coverImage, !isOpen && styles.coverImageClosed]}
            resizeMode="cover"
          />

          <View style={styles.scrimTopSoft} />
          <View style={styles.scrimMid} />
          <View style={styles.scrimBottom} />

          {!isOpen && <View style={styles.closedVeil} />}

          <View style={styles.coverTopRow}>
            <View
              style={[
                styles.statusPill,
                isOpen ? styles.openPill : styles.closedPill,
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  !isOpen && styles.closedPillText,
                ]}
              >
                {isOpen ? 'Ouvert' : 'Fermé'}
              </Text>
            </View>

            {!isOpen ? (
              <View style={styles.nextOpenPill}>
                <Ionicons name="time-outline" size={12} color="#FFFFFF" />
                <Text style={styles.nextOpenText}>{nextOpeningLabel}</Text>
              </View>
            ) : item.distanceKm != null ? (
              <View style={styles.distancePill}>
                <Ionicons name="navigate-outline" size={11} color="#FFFFFF" />
                <Text style={styles.distancePillText}>
                  {item.distanceKm.toFixed(1)} km
                </Text>
              </View>
            ) : isPartner ? (
              <View style={styles.partnerPill}>
                <Text style={styles.partnerPillText}>Partenaire</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.coverBottom}>
            <Text style={styles.restNameHero} numberOfLines={1}>
              {item.name}
            </Text>
            {landmark ? (
              <Text style={styles.restMetaHero} numberOfLines={1}>
                {landmark}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.cardFooter}>
          <View style={styles.footerItem}>
            <Ionicons
              name="bicycle-outline"
              size={16}
              color={isOpen ? ORANGE : '#9CA3AF'}
            />
            <Text
              style={[styles.footerText, !isOpen && styles.footerTextClosed]}
            >
              Livraison {formatDZD(FLAT_DELIVERY_FEE)}
            </Text>
          </View>

          {!isOpen ? (
            <View style={styles.footerItem}>
              <Ionicons name="lock-closed-outline" size={14} color="#B91C1C" />
              <Text style={styles.footerClosedHint}>{nextOpeningLabel}</Text>
            </View>
          ) : prepTime ? (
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
        <ActivityIndicator size="large" color={ORANGE} />
        <Text style={{ marginTop: 10, color: '#6B7280' }}>
          Recherche des restaurants proches…
        </Text>
        <Text style={{ marginTop: 4, color: '#9CA3AF', fontSize: 12.5 }}>
          جاري البحث عن المطاعم القريبة منك…
        </Text>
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
              <Ionicons name="storefront-outline" size={42} color="#9CA3AF" />
              <Text style={styles.emptyTitle}>
                {detectedCity && !browseAllCities
                  ? `Fort4Food arrive bientôt à ${detectedCity} !`
                  : 'Aucun restaurant disponible dans cette zone.'}
              </Text>
              <Text style={styles.emptyText}>
                Aucun partenaire n’est encore ouvert dans un rayon de{' '}
                {DEFAULT_RADIUS_KM} km.
              </Text>
              <Text style={styles.emptyAr}>
                لا توجد مطاعم قريبة حالياً — اضغط بالأسفل لعرض كل المدن المتاحة
              </Text>
              {!browseAllCities && (
                <TouchableOpacity
                  style={styles.browseAllBtn}
                  onPress={handleBrowseAll}
                >
                  <Text style={styles.browseAllText}>
                    Voir toutes les villes
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          ) : null
        }
        contentContainerStyle={[
          styles.listContent,
          totalItems > 0 && { paddingBottom: 104 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchData(true)}
            colors={[ORANGE]}
          />
        }
      />

      {totalItems > 0 && (
        <TouchableOpacity
          style={styles.cartPill}
          onPress={() => navigation.navigate('Cart')}
          activeOpacity={0.9}
        >
          <View style={styles.cartLeft}>
            <View style={styles.cartBadge}>
              <Text style={styles.cartBadgeText}>{totalItems}</Text>
            </View>
            <Text style={styles.cartLabel}>Panier</Text>
          </View>
          <Text style={styles.cartPrice}>{formatDZD(total)}</Text>
        </TouchableOpacity>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAFA' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAFAFA',
  },
  listContent: { padding: 16, paddingBottom: 24 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  greeting: { fontSize: 19, fontWeight: '800', color: '#111827' },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  locationRow: { fontSize: 12.5, color: '#6B7280', flexShrink: 1 },
  arLocationHint: { fontSize: 11.5, color: ORANGE, marginTop: 2, fontWeight: '600' },
  opsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFEDD5',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  opsBtnText: { fontSize: 12.5, fontWeight: '700', color: ORANGE },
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
  chipActive: { backgroundColor: ORANGE, borderColor: ORANGE },
  chipText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  chipTextActive: { color: '#FFFFFF' },
  section: { marginBottom: 16 },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 8,
  },
  countLabel: { fontSize: 12.5, color: '#6B7280', fontWeight: '600' },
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
    marginBottom: 15,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  restCardClosed: { opacity: 0.88 },
  coverWrap: {
    height: 184,
    width: '100%',
    position: 'relative',
    backgroundColor: '#111827',
  },
  coverImage: { width: '100%', height: '100%' },
  coverImageClosed: { opacity: 0.5 },

  scrimTopSoft: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.14)',
  },
  scrimMid: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '62%',
    backgroundColor: 'rgba(0, 0, 0, 0.34)',
  },
  scrimBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '44%',
    backgroundColor: 'rgba(0, 0, 0, 0.52)',
  },
  closedVeil: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(17, 24, 39, 0.32)',
  },

  coverTopRow: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  openPill: { backgroundColor: '#DCFCE7' },
  closedPill: { backgroundColor: '#FEE2E2' },
  statusPillText: { fontSize: 11.5, fontWeight: '800', color: '#15803D' },
  closedPillText: { color: '#B91C1C' },
  nextOpenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(17, 24, 39, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  nextOpenText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  distancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(17, 24, 39, 0.75)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  distancePillText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  partnerPill: {
    backgroundColor: 'rgba(234, 88, 12, 0.92)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  partnerPillText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },

  coverBottom: { position: 'absolute', left: 14, right: 14, bottom: 13 },
  restNameHero: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  restMetaHero: {
    fontSize: 12.5,
    color: '#F3F4F6',
    marginTop: 2,
    textShadowColor: 'rgba(0, 0, 0, 0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },

  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  footerItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  footerText: { fontSize: 13, fontWeight: '700', color: '#111827' },
  footerTextClosed: { color: '#6B7280' },
  footerMuted: { fontSize: 13, color: '#6B7280', fontWeight: '500' },
  footerClosedHint: { fontSize: 12.5, color: '#B91C1C', fontWeight: '700' },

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
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
    textAlign: 'center',
  },
  emptyText: {
    marginTop: 6,
    color: '#6B7280',
    fontSize: 13.5,
    textAlign: 'center',
  },
  emptyAr: {
    marginTop: 6,
    color: ORANGE,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  browseAllBtn: {
    marginTop: 16,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FDBA74',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  browseAllText: { color: ORANGE, fontWeight: '700', fontSize: 13.5 },

  cartPill: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 18,
    backgroundColor: ORANGE,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  cartLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cartBadge: {
    backgroundColor: 'rgba(255,255,255,0.24)',
    minWidth: 26,
    height: 26,
    paddingHorizontal: 7,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBadgeText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  cartLabel: { color: '#FFFFFF', fontWeight: '800', fontSize: 15.5 },
  cartPrice: { color: '#FFFFFF', fontWeight: '800', fontSize: 15.5 },
});