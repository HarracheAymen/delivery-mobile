import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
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

export default function OpsScreen({ navigation }) {
  const { user } = useAuth();
  const [tab, setTab] = useState('courier'); // Start on courier so PLACED orders can be accepted
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const joinedOrders = useRef(new Set());

  const fetchOrders = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await api.get('/orders');
      setOrders(extractList(res.data, ['orders']));
    } catch (err) {
      Alert.alert(
        'Erreur',
        err.response?.data?.message || err.message || 'Impossible de charger les commandes.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Join socket room for each active order so room broadcasts arrive live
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

    const onNewOrder = () => {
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
    socket.on('order:new_available', onNewOrder);
    socket.on('order:status_updated', onStatusUpdate);

    return () => {
      socket.off('connect', onConnect);
      socket.off('order:new_available', onNewOrder);
      socket.off('order:status_updated', onStatusUpdate);
    };
  }, [fetchOrders]);

  const acceptOrder = async (orderId) => {
    setUpdatingId(orderId);
    try {
      const driverId = user?.id || user?._id;
      const res = await api.patch(`/orders/${orderId}/accept`, { driverId });
      const updated = res.data?.order;
      setOrders((prev) =>
        prev.map((o) =>
          String(o._id || o.id) === String(orderId)
            ? { ...o, ...(updated || {}), status: 'PREPARING' }
            : o
        )
      );
    } catch (err) {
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
            ? { ...o, ...(updated || {}), status }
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
    tab === 'kitchen'
      ? ['PLACED', 'PREPARING', 'FOOD_READY'].includes(ord.status)
      : ['PLACED', 'FOOD_READY', 'PICKED_UP', 'ARRIVED'].includes(ord.status)
  );

  const renderOrder = ({ item }) => {
    const orderId = item._id || item.id;
    const meta = getStatusMeta(item.status);
    const action =
      tab === 'kitchen'
        ? NEXT_KITCHEN_ACTION[item.status]
        : NEXT_COURIER_ACTION[item.status];
    const isBusy = updatingId === orderId;

    return (
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.cardHeader}
          onPress={() => navigation.navigate('Order', { orderId, order: item })}
        >
          <Text style={styles.orderId}>#{String(orderId).slice(-6).toUpperCase()}</Text>
          <View style={[styles.badge, { backgroundColor: meta.bg }]}>
            <Text style={[styles.badgeText, { color: meta.color }]}>{meta.label}</Text>
          </View>
        </TouchableOpacity>

        {item.restaurant?.name ? (
          <Text style={styles.restLabel}>{item.restaurant.name}</Text>
        ) : null}

        {Array.isArray(item.items) &&
          item.items.map((it, idx) => (
            <Text key={idx} style={styles.itemText}>
              • {it.quantity}× {it.name || 'Article'}
            </Text>
          ))}

        {item.deliveryAddress ? (
          <Text style={styles.address}>
            <Ionicons name="location-outline" size={13} color="#6B7280" />{' '}
            {formatAddress(item.deliveryAddress)}
          </Text>
        ) : null}

        <Text style={styles.totalText}>Total COD : {formatDZD(getOrderTotal(item))}</Text>

        {tab === 'kitchen' && item.status === 'PLACED' && (
          <Text style={styles.waitHint}>
            La cuisine démarrera dès qu’un livreur accepte la course.
          </Text>
        )}

        <View style={styles.actions}>
          {action && (
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: action.color }, isBusy && { opacity: 0.7 }]}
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
                Alert.alert('Annuler ?', 'Voulez-vous annuler cette commande ?', [
                  { text: 'Non', style: 'cancel' },
                  {
                    text: 'Oui, annuler',
                    style: 'destructive',
                    onPress: () => updateStatus(orderId, 'CANCELLED'),
                  },
                ])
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
      <View style={styles.segmentWrap}>
        <View style={styles.segment}>
          <TouchableOpacity
            style={[styles.segBtn, tab === 'courier' && styles.segBtnActive]}
            onPress={() => setTab('courier')}
          >
            <Ionicons
              name="bicycle-outline"
              size={16}
              color={tab === 'courier' ? '#15803D' : '#6B7280'}
            />
            <Text style={[styles.segText, tab === 'courier' && styles.segTextActive]}>Livreur</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.segBtn, tab === 'kitchen' && styles.segBtnActive]}
            onPress={() => setTab('kitchen')}
          >
            <Ionicons
              name="flame-outline"
              size={16}
              color={tab === 'kitchen' ? '#15803D' : '#6B7280'}
            />
            <Text style={[styles.segText, tab === 'kitchen' && styles.segTextActive]}>Cuisine</Text>
          </TouchableOpacity>
        </View>
      </View>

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
            <View style={styles.center}>
              <Text style={{ color: '#6B7280', marginTop: 40 }}>
                {tab === 'kitchen'
                  ? 'Aucune commande en attente en cuisine.'
                  : 'Aucune commande disponible pour livraison.'}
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
  segmentWrap: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  segment: { flexDirection: 'row', backgroundColor: '#F3F4F6', borderRadius: 10, padding: 4 },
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
  card: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, marginBottom: 12, elevation: 1 },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  orderId: { fontSize: 16, fontWeight: '800', color: '#111827' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  restLabel: { fontSize: 13, fontWeight: '700', color: '#15803D', marginBottom: 4 },
  itemText: { fontSize: 14, color: '#374151', marginBottom: 2 },
  address: { fontSize: 12, color: '#6B7280', marginTop: 6 },
  totalText: { fontSize: 14, fontWeight: '700', color: '#111827', marginTop: 6 },
  waitHint: { fontSize: 12, color: '#B45309', marginTop: 8, fontStyle: 'italic' },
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