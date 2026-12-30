import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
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
  ORDER_STEPS,
  formatAddress,
  formatDZD,
  getOrderTotal,
  getStatusMeta,
} from '../utils/orderStatus';

export default function OrderScreen({ route, navigation }) {
  const initialOrder = route.params?.order || null;
  const activeOrderId = route.params?.orderId || initialOrder?._id || initialOrder?.id;
  const { user } = useAuth();
  const canAccessOps = ['restaurant_owner', 'courier', 'driver', 'admin'].includes(user?.role);
  const [order, setOrder] = useState(initialOrder);
  const [refreshing, setRefreshing] = useState(false);
  const [socketConnected, setSocketConnected] = useState(socket.connected);

  const fetchOrder = useCallback(async () => {
    if (!activeOrderId) return;
    setRefreshing(true);
    try {
      const res = await api.get(`/orders/${activeOrderId}`);
      const fetched = res.data?.order || res.data?.data || res.data;
      if (fetched) setOrder(fetched);
    } catch {
      // Keep current state
    } finally {
      setRefreshing(false);
    }
  }, [activeOrderId]);

  useEffect(() => {
    if (!activeOrderId) return;
    if (!socket.connected) socket.connect();

    const joinRoom = () => socket.emit('order:join', activeOrderId);
    if (socket.connected) joinRoom();

    const onConnect = () => {
      setSocketConnected(true);
      joinRoom();
    };
    const onDisconnect = () => setSocketConnected(false);

    const onStatusUpdate = (payload) => {
      const incomingId = payload?.orderId || payload?._id || payload?.order?._id;
      if (String(incomingId) !== String(activeOrderId)) return;

      setOrder((prev) => ({
        ...(prev || {}),
        _id: prev?._id || activeOrderId,
        status: payload?.status || payload?.order?.status || prev?.status,
        ...(payload?.driverId ? { driver: payload.driverId } : {}),
      }));
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('order:status_updated', onStatusUpdate);

    return () => {
      socket.emit('order:leave', activeOrderId);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('order:status_updated', onStatusUpdate);
    };
  }, [activeOrderId]);

  const currentStatus = order?.status || 'PLACED';
  const meta = getStatusMeta(currentStatus);
  const currentIdx = ORDER_STEPS.indexOf(currentStatus);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={fetchOrder} colors={['#15803D']} />
        }
      >
        <View style={styles.card}>
          <View style={styles.topRow}>
            <View>
              <Text style={styles.caption}>Commande en cours</Text>
              <Text style={styles.orderId}>ID: {String(activeOrderId || '').slice(-10)}</Text>
            </View>
            <View style={styles.liveChip}>
              <View
                style={[
                  styles.dot,
                  { backgroundColor: socketConnected ? '#16A34A' : '#DC2626' },
                ]}
              />
              <Text style={styles.liveText}>{socketConnected ? 'Temps réel' : 'Hors ligne'}</Text>
            </View>
          </View>

          <View style={[styles.statusBanner, { backgroundColor: meta.bg }]}>
            <Ionicons name={meta.icon} size={22} color={meta.color} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.statusTitle, { color: meta.color }]}>{meta.label}</Text>
              <Text style={[styles.statusCode, { color: meta.color }]}>{currentStatus}</Text>
            </View>
          </View>

          {currentStatus !== 'CANCELLED' && (
            <View style={styles.stepper}>
              {ORDER_STEPS.map((step, index) => {
                const stepMeta = getStatusMeta(step);
                const done = index < currentIdx;
                const active = index === currentIdx;

                return (
                  <View key={step} style={styles.stepRow}>
                    <View style={styles.stepLeft}>
                      <View
                        style={[
                          styles.circle,
                          done && styles.circleDone,
                          active && styles.circleActive,
                        ]}
                      >
                        {done ? (
                          <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                        ) : (
                          <View style={[styles.innerDot, active && { backgroundColor: '#FFFFFF' }]} />
                        )}
                      </View>
                      {index < ORDER_STEPS.length - 1 && (
                        <View style={[styles.line, done && styles.lineDone]} />
                      )}
                    </View>
                    <Text
                      style={[
                        styles.stepLabel,
                        (done || active) && styles.stepLabelActive,
                        active && { color: '#15803D' },
                      ]}
                    >
                      {stepMeta.label}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {order && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Détails</Text>
            {order.restaurant?.name ? (
              <Text style={styles.detailLine}>Restaurant : {order.restaurant.name}</Text>
            ) : null}
            {order.deliveryAddress ? (
              <Text style={styles.detailLine}>Adresse : {formatAddress(order.deliveryAddress)}</Text>
            ) : null}
            {Array.isArray(order.items) &&
              order.items.map((it, idx) => (
                <View key={idx} style={styles.itemLine}>
                  <Text style={styles.itemText}>
                    {it.quantity}× {it.name || 'Article'}
                  </Text>
                  {it.price ? (
                    <Text style={styles.itemText}>
                      {formatDZD(Number(it.price) * Number(it.quantity || 1))}
                    </Text>
                  ) : null}
                </View>
              ))}
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total à payer</Text>
              <Text style={styles.totalVal}>{formatDZD(getOrderTotal(order))}</Text>
            </View>
          </View>
        )}

       {canAccessOps && (
          <TouchableOpacity style={styles.opsShortcut} onPress={() => navigation.navigate('Ops')}>
            <Ionicons name="swap-horizontal-outline" size={18} color="#15803D" />
            <Text style={styles.opsShortcutText}>Tester côté Cuisine / Livreur (en direct)</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F3F4F6' },
  content: { padding: 16 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, marginBottom: 12, elevation: 1 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  caption: { fontSize: 12, color: '#6B7280', fontWeight: '600' },
  orderId: { fontSize: 16, fontWeight: '800', color: '#111827', marginTop: 2 },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  liveText: { fontSize: 11, fontWeight: '700', color: '#374151' },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    marginTop: 14,
  },
  statusTitle: { fontSize: 16, fontWeight: '800' },
  statusCode: { fontSize: 11, fontWeight: '700', marginTop: 1, opacity: 0.85 },
  stepper: { marginTop: 18, paddingLeft: 4 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start' },
  stepLeft: { alignItems: 'center', marginRight: 12 },
  circle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleDone: { backgroundColor: '#15803D' },
  circleActive: { backgroundColor: '#16A34A', borderWidth: 3, borderColor: '#BBF7D0' },
  innerDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#9CA3AF' },
  line: { width: 2, height: 26, backgroundColor: '#E5E7EB' },
  lineDone: { backgroundColor: '#15803D' },
  stepLabel: { fontSize: 14, color: '#9CA3AF', paddingTop: 2, fontWeight: '500' },
  stepLabelActive: { color: '#111827', fontWeight: '700' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#111827', marginBottom: 8 },
  detailLine: { fontSize: 13, color: '#4B5563', marginBottom: 6 },
  itemLine: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  itemText: { fontSize: 14, color: '#111827' },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    marginTop: 8,
    paddingTop: 10,
  },
  totalLabel: { fontSize: 15, fontWeight: '700', color: '#111827' },
  totalVal: { fontSize: 15, fontWeight: '800', color: '#15803D' },
  opsShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#DCFCE7',
    paddingVertical: 14,
    borderRadius: 12,
  },
  opsShortcutText: { color: '#15803D', fontWeight: '700', fontSize: 14 },
});