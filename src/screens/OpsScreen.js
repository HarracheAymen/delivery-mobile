import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api, socket } from '../config/api';
import { useAuth } from '../context/AuthContext';
import {
  NEXT_COURIER_ACTION,
  NEXT_KITCHEN_ACTION,
  extractList,
  formatAddress,
  formatDZD,
  getOrderTotal,
  getStatusMeta,
} from '../utils/orderStatus';

function getValidCoords(location) {
  const coords = location?.coordinates;
  if (!Array.isArray(coords) || coords.length !== 2) return null;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || (lng === 0 && lat === 0)) {
    return null;
  }
  return [lng, lat];
}

function mergeOrderSafe(prevOrder, updatedOrder, fallbackPatch = {}) {
  if (!updatedOrder) return { ...prevOrder, ...fallbackPatch };
  return {
    ...prevOrder,
    ...updatedOrder,
    customer:
      updatedOrder.customer && typeof updatedOrder.customer === 'object'
        ? updatedOrder.customer
        : prevOrder.customer,
    restaurant:
      updatedOrder.restaurant && typeof updatedOrder.restaurant === 'object'
        ? updatedOrder.restaurant
        : prevOrder.restaurant,
    driver:
      updatedOrder.driver && typeof updatedOrder.driver === 'object'
        ? updatedOrder.driver
        : prevOrder.driver,
    ...fallbackPatch,
  };
}

export default function OpsScreen({ navigation }) {
  const { user, refreshUser } = useAuth();
  const role = user?.role;
  const isAdmin = role === 'admin';
  const isOwner = role === 'restaurant_owner';
  const isCourier = role === 'courier' || role === 'driver';

  const [adminTab, setAdminTab] = useState('courier');
  const activeTab = isOwner ? 'kitchen' : isCourier ? 'courier' : adminTab;

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const joinedOrders = useRef(new Set());

  const fetchOrders = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        const res = await api.get('/orders');
        setOrders(extractList(res.data, ['orders']));
      } catch (err) {
        if (err.response?.data?.code === 'COURIER_NOT_APPROVED') {
          await refreshUser?.();
          return;
        }
        Alert.alert(
          'Erreur',
          err.response?.data?.message ||
            err.message ||
            'Impossible de charger les commandes.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [refreshUser]
  );

  useEffect(() => {
    orders.forEach((ord) => {
      const id = ord._id || ord.id;
      if (id && !joinedOrders.current.has(String(id))) {
        socket.emit('order:join', id);
        joinedOrders.current.add(String(id));
      }
    });
  }, [orders]);

  useEffect(() => {
    fetchOrders(false);
    if (!socket.connected) socket.connect();

    const onConnect = () => {
      joinedOrders.current.forEach((id) => socket.emit('order:join', id));
    };

    const onRefreshNeeded = () => {
      fetchOrders(false);
    };

    const onStatusUpdate = (payload) => {
      const id = payload?.orderId || payload?._id;
      if (!id) return;
      setOrders((prev) =>
        prev.map((o) =>
          String(o._id || o.id) === String(id)
            ? { ...o, status: payload.status || o.status }
            : o
        )
      );
    };

    socket.on('connect', onConnect);
    socket.on('order:new_available', onRefreshNeeded);
    socket.on('order:taken', onRefreshNeeded);
    socket.on('order:incoming', onRefreshNeeded);
    socket.on('kitchen:start_cooking', onRefreshNeeded);
    socket.on('order:status_updated', onStatusUpdate);

    return () => {
      socket.off('connect', onConnect);
      socket.off('order:new_available', onRefreshNeeded);
      socket.off('order:taken', onRefreshNeeded);
      socket.off('order:incoming', onRefreshNeeded);
      socket.off('kitchen:start_cooking', onRefreshNeeded);
      socket.off('order:status_updated', onStatusUpdate);
    };
  }, [fetchOrders]);

  const openInMaps = async (location, fallbackQuery) => {
    const coords = getValidCoords(location);
    const query = String(fallbackQuery || '').trim();
    const url = coords
      ? `https://www.google.com/maps/search/?api=1&query=${coords[1]},${coords[0]}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          query ? `${query}, Algérie` : 'Algérie'
        )}`;

    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(
        'Erreur',
        'Impossible d’ouvrir Google Maps.\nتعذر فتح خرائط Google.'
      );
    }
  };

  const callPhone = async (phoneNumber) => {
    const cleaned = String(phoneNumber || '').replace(/\s+/g, '');
    if (!cleaned) {
      Alert.alert(
        'Numéro indisponible',
        'Aucun numéro de téléphone enregistré.\nلا يوجد رقم هاتف مسجّل.'
      );
      return;
    }
    try {
      await Linking.openURL(`tel:${cleaned}`);
    } catch {
      Alert.alert(
        'Erreur',
        'Impossible de lancer l’appel.\nتعذر إجراء المكالمة.'
      );
    }
  };

  const acceptOrder = async (orderId) => {
    setUpdatingId(orderId);
    try {
      const driverId = user?.id || user?._id;
      const res = await api.patch(`/orders/${orderId}/accept`, { driverId });
      const updated = res.data?.order;
      setOrders((prev) =>
        prev.map((o) =>
          String(o._id || o.id) === String(orderId)
            ? mergeOrderSafe(o, updated, { status: 'PREPARING' })
            : o
        )
      );
    } catch (err) {
      if (err.response?.data?.code === 'COURIER_NOT_APPROVED') {
        await refreshUser?.();
        return;
      }
      Alert.alert('Erreur', err.response?.data?.message || err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const updateStatus = async (orderId, status) => {
    setUpdatingId(orderId);
    try {
      const res = await api.patch(`/orders/${orderId}/status`, { status });
      const updated = res.data?.order;
      setOrders((prev) =>
        prev.map((o) =>
          String(o._id || o.id) === String(orderId)
            ? mergeOrderSafe(o, updated, { status })
            : o
        )
      );
    } catch (err) {
      Alert.alert('Transition refusée', err.response?.data?.message || err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredOrders = orders.filter((ord) =>
    activeTab === 'kitchen'
      ? ['PLACED', 'PREPARING', 'FOOD_READY'].includes(ord.status)
      : ['PLACED', 'PREPARING', 'FOOD_READY', 'PICKED_UP', 'ARRIVED'].includes(
          ord.status
        )
  );

  const canOpenOrderDetail =
    isAdmin && navigation.getState?.()?.routeNames?.includes('Order');

  const renderOrder = ({ item }) => {
    const orderId = item._id || item.id;
    const meta = getStatusMeta(item.status);
    const action =
      activeTab === 'kitchen'
        ? NEXT_KITCHEN_ACTION[item.status]
        : NEXT_COURIER_ACTION[item.status];
    const isBusy = updatingId === orderId;

    const restAddress = [
      item.restaurant?.addressDetails?.streetOrLandmark || item.restaurant?.name,
      item.restaurant?.addressDetails?.city,
    ]
      .filter(Boolean)
      .join(', ');

    const customerAddress = formatAddress(item.deliveryAddress);
    const hasCustomerExactGps = Boolean(item.deliveryAddress?.isExactGps);
    const customerName =
      item.customer?.fullName || item.customer?.name || 'Client';
    const customerPhone = item.customer?.phone || '';
    const restPhone =
      item.restaurant?.phone || item.restaurant?.owner?.phone || '';

    return (
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.cardHeader}
          disabled={!canOpenOrderDetail}
          onPress={() =>
            navigation.navigate('Order', { orderId, order: item })
          }
        >
          <Text style={styles.orderId}>
            #{String(orderId).slice(-6).toUpperCase()}
          </Text>
          <View style={[styles.badge, { backgroundColor: meta.bg }]}>
            <Text style={[styles.badgeText, { color: meta.color }]}>
              {meta.label}
            </Text>
          </View>
        </TouchableOpacity>

        {item.restaurant?.name ? (
          <Text style={styles.restLabel}>🏪 {item.restaurant.name}</Text>
        ) : null}

        {Array.isArray(item.items) &&
          item.items.map((it, idx) => (
            <Text key={idx} style={styles.itemText}>
              • {it.quantity}× {it.name || 'Article'}
            </Text>
          ))}

        {item.notes ? (
          <Text style={styles.noteText}>📝 {item.notes}</Text>
        ) : null}

        {/* Customer info line */}
        {activeTab === 'courier' && (
          <View style={styles.clientRow}>
            <Ionicons name="person-outline" size={14} color="#374151" />
            <Text style={styles.clientText}>
              {customerName}
              {customerPhone ? ` • ${customerPhone}` : ''}
            </Text>
          </View>
        )}

        {item.deliveryAddress ? (
          <View style={styles.addressRow}>
            <Ionicons name="location-outline" size={14} color="#6B7280" />
            <Text style={styles.address} numberOfLines={2}>
              {customerAddress}
            </Text>
            {hasCustomerExactGps ? (
              <View style={styles.gpsPill}>
                <Text style={styles.gpsPillText}>GPS exact</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Courier Navigation & Call Buttons */}
        {activeTab === 'courier' && (
          <View style={styles.courierTools}>
            <Text style={styles.arToolsHint}>
              استعمل Maps للوصول للمطعم والزبون، أو اتصل بهما مباشرة
            </Text>

            <View style={styles.navRow}>
              <TouchableOpacity
                style={styles.mapBtn}
                onPress={() =>
                  openInMaps(item.restaurant?.location, restAddress)
                }
              >
                <Ionicons name="restaurant-outline" size={14} color="#EA580C" />
                <Text style={styles.mapBtnText}>Maps Resto</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.mapBtn, styles.mapBtnClient]}
                onPress={() =>
                  openInMaps(item.deliveryAddress?.location, customerAddress)
                }
              >
                <Ionicons name="navigate-outline" size={14} color="#15803D" />
                <Text style={[styles.mapBtnText, { color: '#15803D' }]}>
                  Maps Client
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.navRow}>
              <TouchableOpacity
                style={[
                  styles.callBtnClient,
                  !customerPhone && { opacity: 0.5 },
                ]}
                onPress={() => callPhone(customerPhone)}
                disabled={!customerPhone}
              >
                <Ionicons name="call" size={15} color="#FFFFFF" />
                <Text style={styles.callBtnClientText}>
                  Appeler Client{customerPhone ? ` (${customerPhone})` : ''}
                </Text>
              </TouchableOpacity>

              {restPhone ? (
                <TouchableOpacity
                  style={styles.callBtnResto}
                  onPress={() => callPhone(restPhone)}
                >
                  <Ionicons name="call-outline" size={15} color="#1D4ED8" />
                  <Text style={styles.callBtnRestoText}>Resto</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        )}

        <Text style={styles.totalText}>
          Total COD : {formatDZD(getOrderTotal(item))}
        </Text>

        {activeTab === 'kitchen' && item.status === 'PLACED' && (
          <View style={styles.waitBox}>
            <Text style={styles.waitHint}>
              La cuisine démarrera dès qu’un livreur accepte la course.
            </Text>
            <Text style={styles.waitHintAr}>
              انتظر قبول الموصل قبل البدء في تحضير الطلب.
            </Text>
          </View>
        )}

        {activeTab === 'courier' && item.status === 'PREPARING' && (
          <View style={styles.waitBox}>
            <Text style={styles.waitHint}>
              Course acceptée — rendez-vous au restaurant pendant la préparation.
            </Text>
            <Text style={styles.waitHintAr}>
              تم قبول الطلب — توجه إلى المطعم أثناء التحضير.
            </Text>
          </View>
        )}

        <View style={styles.actions}>
          {action && (
            <TouchableOpacity
              style={[
                styles.actionBtn,
                { backgroundColor: action.color },
                isBusy && { opacity: 0.7 },
              ]}
              onPress={() =>
                action.type === 'accept'
                  ? acceptOrder(orderId)
                  : updateStatus(orderId, action.nextStatus)
              }
              disabled={isBusy}
            >
              {isBusy ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.actionText}>{action.label}</Text>
              )}
            </TouchableOpacity>
          )}

          {['PLACED', 'PREPARING'].includes(item.status) && (
            <TouchableOpacity
              style={styles.cancelBtn}
              disabled={isBusy}
              onPress={() =>
                Alert.alert(
                  'Annuler ?',
                  'Voulez-vous annuler cette commande ?\nهل تريد إلغاء هذا الطلب؟',
                  [
                    { text: 'Non', style: 'cancel' },
                    {
                      text: 'Oui, annuler',
                      style: 'destructive',
                      onPress: () => updateStatus(orderId, 'CANCELLED'),
                    },
                  ]
                )
              }
            >
              <Text style={styles.cancelText}>Annuler</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      {isAdmin && (
        <View style={styles.segmentWrap}>
          <View style={styles.segment}>
            <TouchableOpacity
              style={[
                styles.segBtn,
                activeTab === 'courier' && styles.segBtnActive,
              ]}
              onPress={() => setAdminTab('courier')}
            >
              <Ionicons
                name="bicycle-outline"
                size={16}
                color={activeTab === 'courier' ? '#15803D' : '#6B7280'}
              />
              <Text
                style={[
                  styles.segText,
                  activeTab === 'courier' && styles.segTextActive,
                ]}
              >
                Livreur
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.segBtn,
                activeTab === 'kitchen' && styles.segBtnActive,
              ]}
              onPress={() => setAdminTab('kitchen')}
            >
              <Ionicons
                name="flame-outline"
                size={16}
                color={activeTab === 'kitchen' ? '#15803D' : '#6B7280'}
              />
              <Text
                style={[
                  styles.segText,
                  activeTab === 'kitchen' && styles.segTextActive,
                ]}
              >
                Cuisine
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#15803D" />
        </View>
      ) : (
        <FlatList
          data={filteredOrders}
          keyExtractor={(item, idx) => String(item._id || item.id || idx)}
          renderItem={renderOrder}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyText}>
                {activeTab === 'kitchen'
                  ? 'Aucune commande en attente en cuisine.'
                  : 'Aucune commande disponible pour livraison.'}
              </Text>
              <Text style={styles.emptyAr}>
                {activeTab === 'kitchen'
                  ? 'لا توجد طلبات جديدة للمطبخ حالياً.'
                  : 'لا توجد طلبات توصيل متاحة حالياً.'}
              </Text>
            </View>
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchOrders(true)}
              colors={['#15803D']}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F3F4F6' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyWrap: { alignItems: 'center', marginTop: 48, paddingHorizontal: 20 },
  emptyText: { color: '#6B7280', fontSize: 14, textAlign: 'center' },
  emptyAr: { color: '#9CA3AF', fontSize: 13, marginTop: 4, textAlign: 'center' },
  segmentWrap: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    padding: 4,
  },
  segBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
  },
  segBtnActive: { backgroundColor: '#FFFFFF', elevation: 1 },
  segText: { fontSize: 14, fontWeight: '600', color: '#6B7280' },
  segTextActive: { color: '#15803D' },
  list: { padding: 16 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  orderId: { fontSize: 16, fontWeight: '800', color: '#111827' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  restLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#15803D',
    marginBottom: 6,
  },
  itemText: { fontSize: 14, color: '#374151', marginBottom: 2 },
  noteText: {
    fontSize: 12.5,
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    marginTop: 6,
  },
  clientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
  },
  clientText: { fontSize: 13, fontWeight: '700', color: '#111827' },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 5,
  },
  address: { flex: 1, fontSize: 12.5, color: '#4B5563' },
  gpsPill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  gpsPillText: { fontSize: 10.5, fontWeight: '800', color: '#15803D' },
  courierTools: { gap: 8, marginTop: 10 },
  arToolsHint: { fontSize: 11.5, color: '#6B7280' },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mapBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FDBA74',
    paddingVertical: 8,
    borderRadius: 9,
  },
  mapBtnClient: {
    backgroundColor: '#F0FDF4',
    borderColor: '#86EFAC',
  },
  mapBtnText: { fontSize: 12, fontWeight: '700', color: '#EA580C' },
  callBtnClient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1D4ED8',
    paddingVertical: 9,
    borderRadius: 9,
  },
  callBtnClientText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  callBtnResto: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
  },
  callBtnRestoText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  totalText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginTop: 10,
  },
  waitBox: {
    backgroundColor: '#FFFBEB',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 8,
  },
  waitHint: {
    fontSize: 12,
    color: '#B45309',
    fontStyle: 'italic',
  },
  waitHintAr: {
    fontSize: 12,
    color: '#92400E',
    marginTop: 2,
    fontWeight: '600',
  },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  actionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
  },
  cancelText: { color: '#B91C1C', fontWeight: '700', fontSize: 13 },
});