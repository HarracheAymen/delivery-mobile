import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../config/api';
import { formatDZD, getStatusMeta } from '../utils/orderStatus';

export default function AdminScreen({ navigation }) {
  const [range, setRange] = useState('today');
  const [summary, setSummary] = useState(null);
  const [orders, setOrders] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [couriers, setCouriers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [resetUserId, setResetUserId] = useState('');
  const [resetting, setResetting] = useState(false);
  const [approvingId, setApprovingId] = useState(null);
  const [approvingCourierId, setApprovingCourierId] = useState(null);

  const fetchOverview = useCallback(
    async (selectedRange = range, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      setError('');

      try {
        const [ordersRes, restRes, couriersRes] = await Promise.all([
          api.get(`/admin/orders?range=${selectedRange}`),
          api.get('/admin/restaurants'),
          api.get('/admin/couriers'),
        ]);
        setSummary(ordersRes.data?.summary || null);
        setOrders(Array.isArray(ordersRes.data?.orders) ? ordersRes.data.orders : []);
        setRestaurants(
          Array.isArray(restRes.data?.restaurants) ? restRes.data.restaurants : []
        );
        setCouriers(
          Array.isArray(couriersRes.data?.couriers) ? couriersRes.data.couriers : []
        );
      } catch (err) {
        setError(
          err.response?.data?.message ||
            err.message ||
            'Impossible de charger le tableau admin.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [range]
  );

  useFocusEffect(
    useCallback(() => {
      fetchOverview(range, false);
    }, [fetchOverview, range])
  );

  const handleRangeChange = (nextRange) => {
    setRange(nextRange);
    setLoading(true);
    fetchOverview(nextRange, false);
  };

  const handleResetPassword = async () => {
    const uid = resetUserId.trim();
    if (!uid) {
      Alert.alert('ID requis', 'Entrez l’ID de l’utilisateur (MongoDB _id).');
      return;
    }

    setResetting(true);
    try {
      const res = await api.post(`/admin/users/${uid}/reset-password`);
      const tempPass = res.data?.tempPassword;
      setResetUserId('');
      Alert.alert(
        'Mot de passe temporaire',
        `Nouveau mot de passe :\n\n${tempPass}\n\nTransmettez-le au client/livreur et demandez-lui de le changer.`
      );
    } catch (err) {
      Alert.alert(
        'Erreur',
        err.response?.data?.message ||
          err.message ||
          'Impossible de réinitialiser le mot de passe.'
      );
    } finally {
      setResetting(false);
    }
  };

  const handleToggleApprove = async (restaurant) => {
    const nextApproved = !restaurant.isApproved;
    setApprovingId(restaurant._id);
    try {
      await api.patch(`/admin/restaurants/${restaurant._id}`, {
        isApproved: nextApproved,
      });
      setRestaurants((prev) =>
        prev.map((r) =>
          r._id === restaurant._id ? { ...r, isApproved: nextApproved } : r
        )
      );
    } catch (err) {
      Alert.alert(
        'Erreur',
        err.response?.data?.message || err.message || 'Action impossible.'
      );
    } finally {
      setApprovingId(null);
    }
  };

  const handleToggleCourierApprove = async (courier) => {
    const currentApproved = courier.isApproved === true;
    const nextApproved = !currentApproved;
    setApprovingCourierId(courier._id);
    try {
      await api.patch(`/admin/couriers/${courier._id}`, {
        isApproved: nextApproved,
      });
      setCouriers((prev) =>
        prev.map((c) =>
          c._id === courier._id ? { ...c, isApproved: nextApproved } : c
        )
      );
    } catch (err) {
      Alert.alert(
        'Erreur',
        err.response?.data?.message || err.message || 'Action impossible.'
      );
    } finally {
      setApprovingCourierId(null);
    }
  };

  const renderHeader = () => (
    <View>
      <View style={styles.rangeRow}>
        <TouchableOpacity
          style={[styles.rangeBtn, range === 'today' && styles.rangeBtnActive]}
          onPress={() => handleRangeChange('today')}
        >
          <Text style={[styles.rangeText, range === 'today' && styles.rangeTextActive]}>
            Aujourd’hui
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.rangeBtn, range === '7d' && styles.rangeBtnActive]}
          onPress={() => handleRangeChange('7d')}
        >
          <Text style={[styles.rangeText, range === '7d' && styles.rangeTextActive]}>
            7 derniers jours
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.opsShortcut}
          onPress={() => navigation.navigate('Ops')}
        >
          <Ionicons name="speedometer-outline" size={16} color="#EA580C" />
          <Text style={styles.opsShortcutText}>Ops</Text>
        </TouchableOpacity>
      </View>

      {summary ? (
        <View style={styles.kpiGrid}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Commandes</Text>
            <Text style={styles.kpiVal}>{summary.totalOrders}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Livrées</Text>
            <Text style={[styles.kpiVal, { color: '#15803D' }]}>
              {summary.deliveredCount}
            </Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Annulées / No-show</Text>
            <Text style={[styles.kpiVal, { color: '#B91C1C' }]}>
              {summary.cancelledCount} / {summary.noShowCount}
            </Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>COD encaissé</Text>
            <Text style={[styles.kpiVal, { color: '#EA580C' }]}>
              {formatDZD(summary.codCollected)}
            </Text>
          </View>
          <View style={styles.kpiCardWide}>
            <Text style={styles.kpiLabel}>
              Frais service : {formatDZD(summary.serviceFeeSum)}  •  Livraison :{' '}
              {formatDZD(summary.deliveryFeeSum)}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={styles.resetCard}>
        <Text style={styles.sectionTitle}>Réinitialiser un mot de passe</Text>
        <View style={styles.resetRow}>
          <TextInput
            style={styles.resetInput}
            placeholder="Coller User _id..."
            value={resetUserId}
            onChangeText={setResetUserId}
            autoCapitalize="none"
          />
          <TouchableOpacity
            style={[styles.resetBtn, resetting && { opacity: 0.7 }]}
            onPress={handleResetPassword}
            disabled={resetting}
          >
            {resetting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.resetBtnText}>Générer</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {/* RESTAURANTS */}
      <Text style={styles.sectionTitle}>Restaurants ({restaurants.length})</Text>
      {restaurants.map((r) => {
        const isBusy = approvingId === r._id;
        return (
          <View key={r._id} style={styles.orderCard}>
            <View style={styles.orderTop}>
              <Text style={styles.orderId}>{r.name}</Text>
              <View
                style={[
                  styles.badge,
                  { backgroundColor: r.isApproved ? '#DCFCE7' : '#FEF3C7' },
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    { color: r.isApproved ? '#15803D' : '#B45309' },
                  ]}
                >
                  {r.isApproved ? 'Approuvé' : 'En attente'}
                </Text>
              </View>
            </View>
            <Text style={styles.orderMeta}>
              {r.owner?.fullName || r.owner?.phone || 'Propriétaire'} •{' '}
              {r.isOpen ? 'Ouvert' : 'Fermé'}
            </Text>
            <TouchableOpacity
              style={[
                styles.approveBtn,
                { backgroundColor: r.isApproved ? '#FEE2E2' : '#EA580C' },
                isBusy && { opacity: 0.7 },
              ]}
              onPress={() => handleToggleApprove(r)}
              disabled={isBusy}
            >
              {isBusy ? (
                <ActivityIndicator
                  size="small"
                  color={r.isApproved ? '#B91C1C' : '#FFFFFF'}
                />
              ) : (
                <Text
                  style={[
                    styles.approveBtnText,
                    { color: r.isApproved ? '#B91C1C' : '#FFFFFF' },
                  ]}
                >
                  {r.isApproved ? 'Désapprouver' : 'Approuver'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        );
      })}

      {/* COURIERS */}
      <Text style={[styles.sectionTitle, { marginTop: 8 }]}>
        Livreurs ({couriers.length})
      </Text>
      {couriers.length === 0 ? (
        <View style={styles.orderCard}>
          <Text style={styles.orderMeta}>Aucun livreur inscrit pour le moment.</Text>
        </View>
      ) : (
        couriers.map((c) => {
          const approved = c.isApproved === true;
          const isBusy = approvingCourierId === c._id;
          return (
            <View key={c._id} style={styles.orderCard}>
              <View style={styles.orderTop}>
                <Text style={styles.orderId}>
                  🛵 {c.fullName || 'Livreur'}
                </Text>
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: approved ? '#DCFCE7' : '#FEF3C7' },
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      { color: approved ? '#15803D' : '#B45309' },
                    ]}
                  >
                    {approved ? 'Approuvé' : 'En attente'}
                  </Text>
                </View>
              </View>
              <Text style={styles.orderMeta}>
                {c.phone} • Véhicule : {c.driverProfile?.vehicleType || 'moto'}
              </Text>
              <TouchableOpacity onPress={() => setResetUserId(String(c._id))}>
                <Text style={styles.copyIdText}>Utiliser ID livreur pour reset</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.approveBtn,
                  { backgroundColor: approved ? '#FEE2E2' : '#EA580C' },
                  isBusy && { opacity: 0.7 },
                ]}
                onPress={() => handleToggleCourierApprove(c)}
                disabled={isBusy}
              >
                {isBusy ? (
                  <ActivityIndicator
                    size="small"
                    color={approved ? '#B91C1C' : '#FFFFFF'}
                  />
                ) : (
                  <Text
                    style={[
                      styles.approveBtnText,
                      { color: approved ? '#B91C1C' : '#FFFFFF' },
                    ]}
                  >
                    {approved ? 'Désapprouver' : 'Approuver le livreur'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          );
        })
      )}

      {/* ORDERS */}
      <Text style={[styles.sectionTitle, { marginTop: 8 }]}>
        Commandes ({orders.length})
      </Text>
    </View>
  );

  const renderOrder = ({ item }) => {
    const meta = getStatusMeta(item.status);
    const shortId = String(item._id || '').slice(-6).toUpperCase();
    const customerName = item.customer?.fullName || item.customer?.phone || 'Client';
    const customerId = item.customer?._id || '';

    return (
      <TouchableOpacity
        style={styles.orderCard}
        onPress={() => navigation.navigate('Order', { orderId: item._id, order: item })}
      >
        <View style={styles.orderTop}>
          <Text style={styles.orderId}>
            #{shortId} • {item.restaurant?.name || 'Restaurant'}
          </Text>
          <View style={[styles.badge, { backgroundColor: meta.bg }]}>
            <Text style={[styles.badgeText, { color: meta.color }]}>
              {item.status}
            </Text>
          </View>
        </View>
        <Text style={styles.orderMeta}>
          {customerName} • {formatDZD(item.pricing?.totalAmount || 0)}
        </Text>
        {customerId ? (
          <TouchableOpacity onPress={() => setResetUserId(String(customerId))}>
            <Text style={styles.copyIdText}>Utiliser ID client pour reset</Text>
          </TouchableOpacity>
        ) : null}
      </TouchableOpacity>
    );
  };

  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#EA580C" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <FlatList
        data={orders}
        keyExtractor={(item, idx) => String(item._id || idx)}
        renderItem={renderOrder}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={
          !error ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                Aucune commande sur cette période.
              </Text>
            </View>
          ) : null
        }
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchOverview(range, true)}
            colors={['#EA580C']}
          />
        }
      />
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
  list: { padding: 16, paddingBottom: 32 },
  rangeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
    alignItems: 'center',
  },
  rangeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
  },
  rangeBtnActive: { backgroundColor: '#EA580C', borderColor: '#EA580C' },
  rangeText: { fontSize: 13, fontWeight: '700', color: '#374151' },
  rangeTextActive: { color: '#FFFFFF' },
  opsShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFEDD5',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  opsShortcutText: { fontSize: 12, fontWeight: '700', color: '#EA580C' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  kpiCard: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    elevation: 1,
  },
  kpiCardWide: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    elevation: 1,
  },
  kpiLabel: { fontSize: 12, color: '#6B7280', fontWeight: '600' },
  kpiVal: { fontSize: 18, fontWeight: '800', color: '#111827', marginTop: 4 },
  resetCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    elevation: 1,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 10,
  },
  resetRow: { flexDirection: 'row', gap: 8 },
  resetInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    backgroundColor: '#FAFAFA',
  },
  resetBtn: {
    backgroundColor: '#EA580C',
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 10,
  },
  resetBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  orderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    elevation: 1,
  },
  orderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderId: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    flex: 1,
    paddingRight: 8,
  },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  orderMeta: { fontSize: 13, color: '#4B5563', marginTop: 4 },
  approveBtn: {
    marginTop: 10,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  approveBtnText: {
    fontWeight: '700',
    fontSize: 13,
  },
  copyIdText: {
    fontSize: 12,
    color: '#EA580C',
    fontWeight: '600',
    marginTop: 6,
  },
  errorBox: {
    backgroundColor: '#FEE2E2',
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  errorText: { color: '#B91C1C', fontSize: 13 },
  emptyBox: { alignItems: 'center', paddingVertical: 30 },
  emptyText: { color: '#6B7280', fontSize: 14 },
});