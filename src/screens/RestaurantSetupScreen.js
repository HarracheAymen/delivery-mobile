import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../config/api';
import { formatDZD } from '../utils/orderStatus';

const CATEGORIES = ['Tacos', 'Pizza', 'Burger', 'Grillades', 'Traditionnel', 'Autre'];

export default function RestaurantSetupScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [restaurant, setRestaurant] = useState(null);

  // Restaurant profile fields
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Tacos');
  const [address, setAddress] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [deliveryFee, setDeliveryFee] = useState('200');
  const [isOpen, setIsOpen] = useState(true);

  // Menu items state
  const [menuItems, setMenuItems] = useState([]);
  const [itemName, setItemName] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [addingItem, setAddingItem] = useState(false);

  const loadMyRestaurant = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/restaurants/mine');
      const data = res.data?.restaurant || res.data;
      if (data && data._id) {
        setRestaurant(data);
        setName(data.name || '');
        setCategory(data.category || 'Tacos');
        setAddress(data.address || '');
        setCoverImage(data.coverImage || data.image || '');
        setDeliveryFee(String(data.deliveryFee ?? 200));
        setIsOpen(data.isOpen !== false);
        setMenuItems(Array.isArray(data.menu) ? data.menu : []);
      } else {
        setRestaurant(null);
      }
    } catch (err) {
      // 404 simply means the owner hasn't created their restaurant yet
      if (err.response?.status !== 404) {
        Alert.alert(
          'Erreur',
          err.response?.data?.message || 'Impossible de charger votre restaurant.'
        );
      }
      setRestaurant(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadMyRestaurant();
    }, [loadMyRestaurant])
  );

  const handleSaveProfile = async () => {
    if (!name.trim()) {
      Alert.alert('Nom requis', 'Veuillez entrer le nom de votre restaurant.');
      return;
    }

    const payload = {
      name: name.trim(),
      category,
      address: address.trim(),
      coverImage: coverImage.trim(),
      deliveryFee: Math.max(0, Number(deliveryFee) || 200),
      isOpen,
    };

    setSaving(true);
    try {
      let res;
      if (restaurant?._id) {
        res = await api.patch(`/restaurants/${restaurant._id}`, payload);
      } else {
        res = await api.post('/restaurants', payload);
      }
      const saved = res.data?.restaurant || res.data;
      setRestaurant(saved);
      Alert.alert('Succès', 'Profil du restaurant enregistré.');
    } catch (err) {
      Alert.alert(
        'Erreur',
        err.response?.data?.message || err.message || "Impossible d'enregistrer le restaurant."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddMenuItem = async () => {
    if (!restaurant?._id) {
      Alert.alert('Enregistrez d’abord', 'Sauvegardez le profil de votre restaurant avant d’ajouter des plats.');
      return;
    }
    const priceNum = Number(itemPrice);
    if (!itemName.trim() || !Number.isFinite(priceNum) || priceNum <= 0) {
      Alert.alert('Champs invalides', 'Entrez un nom de plat et un prix valide en DZD.');
      return;
    }

    setAddingItem(true);
    try {
      const res = await api.post(`/restaurants/${restaurant._id}/menu`, {
        name: itemName.trim(),
        description: itemDesc.trim(),
        price: priceNum,
        isAvailable: true,
      });
      const created = res.data?.item || res.data;
      setMenuItems((prev) => [...prev, created]);
      setItemName('');
      setItemDesc('');
      setItemPrice('');
    } catch (err) {
      Alert.alert(
        'Erreur',
        err.response?.data?.message || err.message || "Impossible d'ajouter le plat."
      );
    } finally {
      setAddingItem(false);
    }
  };

  const handleToggleItem = async (item) => {
    const itemId = item._id || item.id;
    const nextState = item.isAvailable === false;
    try {
      await api.patch(`/restaurants/${restaurant._id}/menu/${itemId}`, {
        isAvailable: nextState,
      });
      setMenuItems((prev) =>
        prev.map((m) => ((m._id || m.id) === itemId ? { ...m, isAvailable: nextState } : m))
      );
    } catch (err) {
      Alert.alert('Erreur', err.response?.data?.message || 'Mise à jour impossible.');
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#EA580C" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {/* Header shortcut to Ops */}
        <View style={styles.topRow}>
          <Text style={styles.heading}>
            {restaurant ? 'Gérer mon restaurant' : 'Créer mon restaurant'}
          </Text>
          <TouchableOpacity style={styles.opsBtn} onPress={() => navigation.navigate('Ops')}>
            <Ionicons name="receipt-outline" size={16} color="#EA580C" />
            <Text style={styles.opsBtnText}>Commandes</Text>
          </TouchableOpacity>
        </View>

        {/* Profile Form */}
        <View style={styles.card}>
          <Text style={styles.label}>Nom du restaurant *</Text>
          <TextInput
            style={styles.input}
            placeholder="Ex: Tacos El Bahia"
            value={name}
            onChangeText={setName}
          />

          <Text style={styles.label}>Catégorie / Spécialité</Text>
          <View style={styles.chipRow}>
            {CATEGORIES.map((cat) => (
              <TouchableOpacity
                key={cat}
                style={[styles.chip, category === cat && styles.chipActive]}
                onPress={() => setCategory(cat)}
              >
                <Text style={[styles.chipText, category === cat && styles.chipTextActive]}>
                  {cat}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Adresse / Repère (Aïn Beïda)</Text>
          <TextInput
            style={styles.input}
            placeholder="Ex: Centre-ville, près de la poste"
            value={address}
            onChangeText={setAddress}
          />

          <Text style={styles.label}>URL de l’image de couverture</Text>
          <TextInput
            style={styles.input}
            placeholder="https://..."
            value={coverImage}
            onChangeText={setCoverImage}
            autoCapitalize="none"
          />
          {coverImage.trim() ? (
            <Image source={{ uri: coverImage.trim() }} style={styles.previewImg} />
          ) : null}

          <Text style={styles.label}>Frais de livraison (DZD)</Text>
          <TextInput
            style={styles.input}
            placeholder="200"
            value={deliveryFee}
            onChangeText={setDeliveryFee}
            keyboardType="numeric"
          />

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Restaurant ouvert</Text>
            <Switch
              value={isOpen}
              onValueChange={setIsOpen}
              trackColor={{ false: '#D1D5DB', true: '#FDBA74' }}
              thumbColor={isOpen ? '#EA580C' : '#F3F4F6'}
            />
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, saving && { opacity: 0.7 }]}
            onPress={handleSaveProfile}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>
                {restaurant ? 'Mettre à jour le profil' : 'Créer et publier'}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Menu Manager */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Menu ({menuItems.length})</Text>

          <TextInput
            style={styles.input}
            placeholder="Nom du plat (ex: Tacos Poulet L)"
            value={itemName}
            onChangeText={setItemName}
          />
          <TextInput
            style={styles.input}
            placeholder="Description courte (optionnel)"
            value={itemDesc}
            onChangeText={setItemDesc}
          />
          <View style={styles.priceRow}>
            <TextInput
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              placeholder="Prix (DZD)"
              value={itemPrice}
              onChangeText={setItemPrice}
              keyboardType="numeric"
            />
            <TouchableOpacity
              style={[styles.addBtn, addingItem && { opacity: 0.7 }]}
              onPress={handleAddMenuItem}
              disabled={addingItem}
            >
              {addingItem ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.addBtnText}>+ Ajouter</Text>
              )}
            </TouchableOpacity>
          </View>

          {menuItems.map((item, idx) => {
            const available = item.isAvailable !== false;
            return (
              <View key={item._id || item.id || idx} style={styles.menuRow}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={[styles.menuName, !available && { color: '#9CA3AF' }]}>
                    {item.name}
                  </Text>
                  <Text style={styles.menuPrice}>{formatDZD(item.price || 0)}</Text>
                </View>
                <Switch
                  value={available}
                  onValueChange={() => handleToggleItem(item)}
                  trackColor={{ false: '#D1D5DB', true: '#BBF7D0' }}
                  thumbColor={available ? '#16A34A' : '#9CA3AF'}
                />
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAFA' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FAFAFA' },
  container: { padding: 16, paddingBottom: 40 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  heading: { fontSize: 19, fontWeight: '800', color: '#111827' },
  opsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFEDD5',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  opsBtnText: { fontSize: 12, fontWeight: '700', color: '#EA580C' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, marginBottom: 16, elevation: 1 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '700', color: '#374151', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#FAFAFA',
    marginBottom: 12,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  chipActive: { backgroundColor: '#EA580C', borderColor: '#EA580C' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  chipTextActive: { color: '#FFFFFF' },
  previewImg: { width: '100%', height: 140, borderRadius: 12, marginBottom: 12 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  switchLabel: { fontSize: 14, fontWeight: '700', color: '#111827' },
  primaryBtn: { backgroundColor: '#EA580C', paddingVertical: 13, borderRadius: 12, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  priceRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  addBtn: { backgroundColor: '#EA580C', paddingHorizontal: 16, justifyContent: 'center', borderRadius: 10 },
  addBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  menuName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  menuPrice: { fontSize: 13, color: '#EA580C', fontWeight: '700', marginTop: 2 },
});