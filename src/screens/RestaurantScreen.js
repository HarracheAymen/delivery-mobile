import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  SectionList,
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

const ORANGE = '#EA580C';
const FALLBACK_BANNER =
  'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=75';

export default function RestaurantScreen({ route, navigation }) {
  const { restaurant } = route.params;
  const restaurantId = restaurant._id || restaurant.id;
  const { addItem, decrementItem, getItemQuantity, totalItems, total } = useCart();

  const [menu, setMenu] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('Tout');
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

  // Extract unique categories in menu order
  const categories = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const item of menu) {
      const cat = (item.category || 'Menu').trim();
      if (!seen.has(cat)) {
        seen.add(cat);
        list.push(cat);
      }
    }
    return list;
  }, [menu]);

  // Group items into sections, filtered by the active sticky tab
  const sections = useMemo(() => {
    const grouped = new Map();
    for (const item of menu) {
      const cat = (item.category || 'Menu').trim();
      if (selectedCategory !== 'Tout' && cat !== selectedCategory) continue;
      if (!grouped.has(cat)) grouped.set(cat, []);
      grouped.get(cat).push(item);
    }
    return Array.from(grouped.entries()).map(([title, data]) => ({
      title,
      data,
    }));
  }, [menu, selectedCategory]);

  const isPartner =
    restaurant.orderMode === 'app_partner' ||
    restaurant.mode === 'PARTNER' ||
    restaurant.isPartner;
  const isOpen = restaurant.isOpen !== false;
  const nextOpeningLabel =
    restaurant.nextOpenTime || restaurant.openingHours || 'Ouvre bientôt';

  const firstMenuPhoto = menu.find((m) => m.image)?.image;
  const bannerUri =
    restaurant.coverImage || restaurant.image || firstMenuPhoto || FALLBACK_BANNER;
  const landmark =
    restaurant.addressDetails?.streetOrLandmark || restaurant.address || 'Aïn Beïda';

  const renderQuickAdd = (item, itemId, qty, hasPhoto) => {
    if (item.isAvailable === false || !isOpen) return null;

    const wrapperStyle = hasPhoto ? styles.floatingControl : styles.inlineControl;

    if (qty > 0) {
      return (
        <View style={[wrapperStyle, styles.stepperPill]}>
          <TouchableOpacity
            style={styles.stepperBtn}
            onPress={() => decrementItem(itemId)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 4 }}
          >
            <Ionicons name="remove" size={16} color={ORANGE} />
          </TouchableOpacity>
          <Text style={styles.stepperQty}>{qty}</Text>
          <TouchableOpacity
            style={[styles.stepperBtn, styles.stepperBtnPlus]}
            onPress={() => addItem(restaurant, item)}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
          >
            <Ionicons name="add" size={16} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      );
    }

    return (
      <TouchableOpacity
        style={[wrapperStyle, styles.quickAddCircle]}
        onPress={() => addItem(restaurant, item)}
        activeOpacity={0.85}
      >
        <Ionicons name="add" size={20} color="#FFFFFF" />
      </TouchableOpacity>
    );
  };

  const renderItem = ({ item }) => {
    const itemId = item._id || item.id;
    const qty = getItemQuantity(itemId);
    const unavailable = item.isAvailable === false || !isOpen;
    const itemPhotoUri = item.image || item.photo || '';

    return (
      <View style={[styles.itemCard, unavailable && styles.itemCardDimmed]}>
        {/* Left: Item text & price */}
        <View style={styles.itemInfo}>
          <Text style={styles.itemName} numberOfLines={2}>
            {item.name}
          </Text>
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
          </View>

          {item.isAvailable === false ? (
            <Text style={styles.unavailText}>Épuisé</Text>
          ) : null}
        </View>

        {/* Right: Dish photo with floating "+" corner button */}
        {itemPhotoUri ? (
          <View style={styles.photoBox}>
            <Image
              source={{ uri: itemPhotoUri }}
              style={[styles.itemImage, unavailable && { opacity: 0.65 }]}
              resizeMode="cover"
            />
            {renderQuickAdd(item, itemId, qty, true)}
          </View>
        ) : (
          <View style={styles.noPhotoAction}>
            {renderQuickAdd(item, itemId, qty, false)}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      {/* Hero Banner with deeper bottom scrim for crisp white text */}
      <View style={styles.bannerWrap}>
        <Image
          source={{ uri: bannerUri }}
          style={[styles.bannerImage, !isOpen && { opacity: 0.55 }]}
          resizeMode="cover"
        />
        <View style={styles.bannerTopWash} />
        <View style={styles.bannerBottomScrim} />

        <View style={styles.bannerContent}>
          <View style={styles.badgesRow}>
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
                {isOpen ? 'Ouvert' : `Fermé • ${nextOpeningLabel}`}
              </Text>
            </View>
            {isPartner ? (
              <View style={styles.partnerPill}>
                <Text style={styles.partnerPillText}>Partenaire</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.restName} numberOfLines={1}>
            {restaurant.name}
          </Text>
          <Text style={styles.restMeta} numberOfLines={1}>
            {landmark} • Livraison {formatDZD(restaurant.deliveryFee ?? 200)}
          </Text>
        </View>
      </View>

      {/* Closed Notice Bar */}
      {!isOpen && (
        <View style={styles.closedBanner}>
          <Ionicons name="time-outline" size={16} color="#991B1B" />
          <Text style={styles.closedBannerText}>
            Boutique actuellement fermée ({nextOpeningLabel}). Consultation du menu uniquement.
          </Text>
        </View>
      )}

      {/* Sticky Horizontal Category Tabs */}
      {!loading && categories.length > 1 && (
        <View style={styles.tabsBar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsContent}
          >
            {['Tout', ...categories].map((cat) => {
              const active = selectedCategory === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  style={[styles.catTab, active && styles.catTabActive]}
                  onPress={() => setSelectedCategory(cat)}
                >
                  <Text
                    style={[
                      styles.catTabText,
                      active && styles.catTabTextActive,
                    ]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Menu List */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={ORANGE} />
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item, idx) => String(item._id || item.id || idx)}
          renderItem={renderItem}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section: { title } }) =>
            categories.length > 1 ? (
              <Text style={styles.sectionHeader}>{title}</Text>
            ) : null
          }
          contentContainerStyle={[
            styles.list,
            totalItems > 0 && { paddingBottom: 104 },
          ]}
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
                <Text style={styles.emptyText}>
                  Aucun plat disponible pour ce restaurant.
                </Text>
              </View>
            ) : null
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchMenu(true)}
              colors={[ORANGE]}
            />
          }
        />
      )}

      {/* Clean Floating Cart Pill */}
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: '#6B7280', marginTop: 40, fontSize: 14 },

  // Hero Banner
  bannerWrap: {
    height: 162,
    width: '100%',
    position: 'relative',
    backgroundColor: '#111827',
  },
  bannerImage: { width: '100%', height: '100%' },
  bannerTopWash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
  },
  bannerBottomScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '66%',
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
  },
  bannerContent: { position: 'absolute', left: 16, right: 16, bottom: 14 },
  badgesRow: { flexDirection: 'row', gap: 8, marginBottom: 6 },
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
  restName: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  restMeta: { fontSize: 12.5, color: '#F3F4F6', marginTop: 2 },

  // Closed Notice
  closedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#FECACA',
  },
  closedBannerText: { flex: 1, fontSize: 12.5, color: '#991B1B', fontWeight: '600' },

  // Sticky Horizontal Category Tabs
  tabsBar: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  tabsContent: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  catTab: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#F4F4F5',
  },
  catTabActive: {
    backgroundColor: ORANGE,
  },
  catTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#3F3F46',
  },
  catTabTextActive: {
    color: '#FFFFFF',
  },

  // Menu Sections & Cards
  list: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28 },
  sectionHeader: {
    fontSize: 17,
    fontWeight: '800',
    color: '#18181B',
    marginTop: 10,
    marginBottom: 10,
  },
  itemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#F4F4F5',
    elevation: 1,
  },
  itemCardDimmed: { opacity: 0.62 },
  itemInfo: { flex: 1, justifyContent: 'space-between', minHeight: 82 },
  itemName: { fontSize: 15.5, fontWeight: '700', color: '#18181B' },
  itemDesc: { fontSize: 12.5, color: '#71717A', marginTop: 4, lineHeight: 17 },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  itemPrice: { fontSize: 15, fontWeight: '800', color: ORANGE },
  prepText: { fontSize: 12, color: '#71717A' },
  unavailText: {
    fontSize: 12,
    color: '#B91C1C',
    fontWeight: '700',
    marginTop: 4,
  },

  // Right-Aligned Photo + Floating Corner "+" Control
  photoBox: {
    width: 96,
    height: 96,
    position: 'relative',
  },
  itemImage: {
    width: 96,
    height: 96,
    borderRadius: 14,
    backgroundColor: '#F4F4F5',
  },
  noPhotoAction: {
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  floatingControl: {
    position: 'absolute',
    right: 6,
    bottom: 6,
  },
  inlineControl: {
    alignSelf: 'center',
  },
  quickAddCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: ORANGE,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    elevation: 3,
  },
  stepperPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    padding: 3,
    gap: 4,
    borderWidth: 1,
    borderColor: '#FED7AA',
    elevation: 3,
  },
  stepperBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFF7ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnPlus: {
    backgroundColor: ORANGE,
  },
  stepperQty: {
    fontSize: 13,
    fontWeight: '800',
    color: '#18181B',
    minWidth: 18,
    textAlign: 'center',
  },

  // Error
  errorBox: {
    backgroundColor: '#FEE2E2',
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  errorText: { color: '#B91C1C', fontSize: 13 },

  // Clean Floating Cart Pill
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