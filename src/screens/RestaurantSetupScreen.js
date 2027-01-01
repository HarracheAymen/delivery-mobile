import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Modal,
  Image,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { api } from '../config/api';
import { useAuth } from '../context/AuthContext';

const ORANGE = '#EA580C';
const BG = '#FAFAFA';
const CARD = '#FFFFFF';
const TEXT = '#18181B';
const MUTED = '#71717A';
const BORDER = '#E4E4E7';

const TOTAL_STEPS = 5;
const PLUS_CODE_REGEX = /^[A-Z0-9]{4}\+[A-Z0-9]{2,3}(\s|$)/i;

const SHOP_TYPES = [
  { id: 'Pizzeria', label: '🍕 Pizzeria' },
  { id: 'Fast Food', label: '🍔 Fast Food' },
  { id: 'Tacos & Sandwichs', label: '🌮 Tacos & Sandwichs' },
  { id: 'Jus & Boissons', label: '🥤 Jus & Boissons' },
  { id: 'Café & Matcha', label: '🍵 Café & Matcha' },
  { id: 'Crêpes & Pancakes', label: '🥞 Crêpes & Pancakes' },
  { id: 'Pâtisserie', label: '🍰 Pâtisserie' },
  { id: 'Glaces', label: '🍦 Glaces' },
  { id: 'Plats Maison', label: '🍲 Plats Maison' },
  { id: 'Autre', label: '✨ Autre' },
];

const MENU_CATEGORIES = [
  'Populaire',
  'Plats',
  'Pizza & Tacos',
  'Boissons',
  'Chaud (Café / Matcha)',
  'Crêpes & Pancakes',
  'Desserts',
  'Suppléments',
];

function cleanPlacePart(value) {
  const s = String(value || '').trim();
  if (!s || PLUS_CODE_REGEX.test(s)) return '';
  return s;
}

function safeNavigate(navigation, routeName, params) {
  const state = navigation.getState?.();
  if (state?.routeNames?.includes(routeName)) {
    navigation.navigate(routeName, params);
    return true;
  }
  const parent = navigation.getParent?.();
  if (parent?.getState?.()?.routeNames?.includes(routeName)) {
    parent.navigate(routeName, params);
    return true;
  }
  return false;
}

export default function RestaurantSetupScreen({ navigation }) {
  const { logout } = useAuth();
  const canGoBackScreen = navigation.canGoBack();

  // 'loading' | 'wizard' | 'pending' | 'approved'
  const [viewMode, setViewMode] = useState('loading');
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  // Existing restaurant info
  const [restaurantId, setRestaurantId] = useState(null);
  const [isApproved, setIsApproved] = useState(false);

  // Wizard state (kept across steps)
  const [shopName, setShopName] = useState('');
  const [shopPhoto, setShopPhoto] = useState('');
  const [selectedTypes, setSelectedTypes] = useState([]);
  const [customType, setCustomType] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [coords, setCoords] = useState(null); // [longitude, latitude]
  const [locating, setLocating] = useState(false);
  const [menuItems, setMenuItems] = useState([]);

  // Step 4 modal state
  const [itemModalVisible, setItemModalVisible] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null);
  const [itemPhoto, setItemPhoto] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('Populaire');
  const [itemDescription, setItemDescription] = useState('');
  const [itemPrice, setItemPrice] = useState('');

  const loadExistingShop = useCallback(async () => {
    try {
      setViewMode('loading');
      const res = await api.get('/restaurants/mine');
      const data = res.data?.restaurant || res.data;

      if (data && data._id) {
        setRestaurantId(data._id);
        setIsApproved(Boolean(data.isApproved));
        setShopName(data.name || '');
        setShopPhoto(data.coverImage || data.image || '');
        setPhone(data.phone || '');

        const addrText =
          typeof data.addressDetails === 'string'
            ? data.addressDetails
            : data.addressDetails?.streetOrLandmark || data.address || '';
        setAddress(addrText);
        setCity(data.addressDetails?.city || '');

        if (
          Array.isArray(data.location?.coordinates) &&
          data.location.coordinates.length === 2
        ) {
          setCoords(data.location.coordinates);
        }

        const cats = Array.isArray(data.categories)
          ? data.categories
          : data.category
          ? [data.category]
          : [];
        const known = SHOP_TYPES.map((t) => t.id);
        setSelectedTypes(cats.filter((c) => known.includes(c)));
        setCustomType(cats.find((c) => !known.includes(c)) || '');

        const rawMenu = res.data?.menu || data.menu || [];
        setMenuItems(
          rawMenu.map((m) => ({
            _id: m._id,
            localId: m._id || `${Date.now()}-${Math.random()}`,
            name: m.name || '',
            category: m.category || 'Populaire',
            description: m.description || '',
            price: Number(m.price) || 0,
            image: m.image || '',
          }))
        );

        setViewMode(data.isApproved ? 'approved' : 'pending');
      } else {
        setViewMode('wizard');
        setStep(1);
      }
    } catch (err) {
      if (err?.response?.status === 404) {
        setViewMode('wizard');
        setStep(1);
      } else {
        Alert.alert(
          'Erreur',
          err?.response?.data?.message ||
            err?.message ||
            'Impossible de charger votre boutique.'
        );
        setViewMode('wizard');
      }
    }
  }, []);

  useEffect(() => {
    loadExistingShop();
  }, [loadExistingShop]);

  // --- Shared Photo Picker (strictly returns base64 data URI) ---
  const pickPhotoAsDataUri = async (aspect = [4, 3]) => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission requise',
          'Autorisez l’accès aux photos pour ajouter une image.\nاسمح بالوصول إلى المعرض لاختيار صورة.'
        );
        return null;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect,
        quality: 0.35,
        base64: true,
      });

      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        if (!asset.base64) {
          Alert.alert(
            'Erreur',
            'Impossible de lire cette image, essayez une autre photo.\nتعذرت قراءة الصورة، جرّب صورة أخرى.'
          );
          return null;
        }
        return `data:image/jpeg;base64,${asset.base64}`;
      }
      return null;
    } catch {
      Alert.alert('Erreur', 'Impossible d’ouvrir la galerie photo.');
      return null;
    }
  };

  const handlePickShopPhoto = async () => {
    const uri = await pickPhotoAsDataUri([16, 9]);
    if (uri) setShopPhoto(uri);
  };

  const handlePickPhoto = async () => {
    const uri = await pickPhotoAsDataUri([4, 3]);
    if (uri) setItemPhoto(uri);
  };

  // --- One-Tap GPS Location ---
  const handleDetectGPS = async () => {
    try {
      setLocating(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'GPS désactivé',
          'Autorisez la localisation pour enregistrer automatiquement la ville et la position de votre boutique.\nيرجى تفعيل GPS لتحديد موقع مطعمك تلقائياً.'
        );
        return;
      }

      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const { latitude, longitude } = pos.coords;
      setCoords([longitude, latitude]);

      try {
        const places = await Location.reverseGeocodeAsync({
          latitude,
          longitude,
        });
        const place = places?.[0];
        if (place) {
          const detectedCity =
            cleanPlacePart(place.city) ||
            cleanPlacePart(place.subregion) ||
            cleanPlacePart(place.region);
          if (detectedCity) {
            setCity(detectedCity);
          }
          if (!address.trim()) {
            const parts = [
              cleanPlacePart(place.street),
              cleanPlacePart(place.district),
              cleanPlacePart(place.name),
            ].filter((p, idx, arr) => p && arr.indexOf(p) === idx);
            if (parts.length > 0) {
              setAddress(parts.slice(0, 2).join(', '));
            }
          }
        }
      } catch {
        // Optional reverse geocode
      }
    } catch {
      Alert.alert(
        'Position introuvable',
        'Activez le GPS de votre téléphone et réessayez.\nفعّل GPS في هاتفك ثم أعد المحاولة.'
      );
    } finally {
      setLocating(false);
    }
  };

  // --- Step Navigation ---
  const handleNext = () => {
    if (step === 1 && !shopName.trim()) {
      Alert.alert(
        'Nom requis',
        'Écrivez le nom de votre restaurant ou boutique.\nاكتب اسم مطعمك أو محلك أولاً.'
      );
      return;
    }
    if (step === 2 && getFinalCategories().length === 0) {
      Alert.alert(
        'Type requis',
        'Choisissez au moins un type de boutique.\nاختر نوعاً واحداً على الأقل.'
      );
      return;
    }
    if (step === 3) {
      if (!coords) {
        Alert.alert(
          'Position GPS requise',
          'Appuyez sur « Utiliser ma position GPS » pour que les clients proches et les livreurs trouvent votre boutique.\nاضغط على زر GPS وأنت داخل المطعم لحفظ الموقع.'
        );
        return;
      }
      if (!phone.trim() || !city.trim() || !address.trim()) {
        Alert.alert(
          'Informations requises',
          'Renseignez le téléphone, la ville et votre adresse.\nيرجى إدخال رقم الهاتف والمدينة والعنوان.'
        );
        return;
      }
    }
    if (step === 4 && menuItems.length === 0) {
      Alert.alert(
        'Menu vide',
        'Ajoutez au moins un article avant de continuer.\nأضف طبقاً واحداً على الأقل قبل المتابعة.'
      );
      return;
    }

    if (step < TOTAL_STEPS) {
      setStep((s) => s + 1);
    }
  };

  const handleBack = () => {
    if (step > 1) {
      setStep((s) => s - 1);
    } else if (restaurantId) {
      setViewMode(isApproved ? 'approved' : 'pending');
    } else if (canGoBackScreen) {
      navigation.goBack();
    }
  };

  const toggleShopType = (id) => {
    setSelectedTypes((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const getFinalCategories = () => {
    const list = selectedTypes.filter((t) => t !== 'Autre');
    if (customType.trim()) list.push(customType.trim());
    return list;
  };

  // --- Menu Item Modal Helpers ---
  const resetItemForm = () => {
    setEditingIndex(null);
    setItemPhoto('');
    setItemName('');
    setItemCategory('Populaire');
    setItemDescription('');
    setItemPrice('');
  };

  const openAddItemModal = () => {
    resetItemForm();
    setItemModalVisible(true);
  };

  const openEditItemModal = (index) => {
    const item = menuItems[index];
    setEditingIndex(index);
    setItemPhoto(item.image || '');
    setItemName(item.name || '');
    setItemCategory(item.category || 'Populaire');
    setItemDescription(item.description || '');
    setItemPrice(String(item.price || ''));
    setItemModalVisible(true);
  };

  const saveModalItem = (addAnother = false) => {
    const numericPrice = Number(itemPrice.replace(/[^0-9.]/g, ''));
    if (!itemName.trim()) {
      Alert.alert(
        'Nom requis',
        'Entrez le nom du plat (ex: Pizza, Tacos, Matcha...).\nأدخل اسم الطبق أو المشروب.'
      );
      return;
    }
    if (!itemPrice.trim() || isNaN(numericPrice) || numericPrice <= 0) {
      Alert.alert(
        'Prix requis',
        'Entrez un prix valide en DA.\nأدخل سعراً صحيحاً بالدينار (دج).'
      );
      return;
    }

    const existing = editingIndex !== null ? menuItems[editingIndex] : null;
    const builtItem = {
      _id: existing?._id,
      localId: existing?.localId || `${Date.now()}-${Math.random()}`,
      name: itemName.trim(),
      category: itemCategory,
      description: itemDescription.trim(),
      price: Math.round(numericPrice),
      image: itemPhoto,
    };

    if (editingIndex !== null) {
      setMenuItems((prev) =>
        prev.map((m, idx) => (idx === editingIndex ? builtItem : m))
      );
    } else {
      setMenuItems((prev) => [...prev, builtItem]);
    }

    if (addAnother) {
      resetItemForm();
    } else {
      resetItemForm();
      setItemModalVisible(false);
    }
  };

  const handleDeleteItem = (index) => {
    Alert.alert(
      'Supprimer',
      `Retirer "${menuItems[index].name}" du menu ?\nهل تريد حذف هذا الطبق من القائمة؟`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () =>
            setMenuItems((prev) => prev.filter((_, idx) => idx !== index)),
        },
      ]
    );
  };

  // --- Final Submit (Step 5 -> Backend) ---
  const handleSubmitAll = async () => {
    if (!coords) {
      Alert.alert(
        'Position GPS requise',
        'Retournez à l’étape 3 et enregistrez la position GPS de votre boutique.\nارجع إلى الخطوة 3 وسجّل موقع مطعمك عبر GPS.'
      );
      return;
    }

    const categories = getFinalCategories();
    const mainPhoto = shopPhoto || menuItems.find((m) => m.image)?.image || '';

    const shopPayload = {
      name: shopName.trim(),
      phone: phone.trim(),
      coverImage: mainPhoto,
      image: mainPhoto,
      addressDetails: {
        streetOrLandmark: address.trim(),
        city: city.trim(),
      },
      location: {
        type: 'Point',
        coordinates: coords,
      },
      categories,
      category: categories[0] || 'Autre',
      prepTimeAverage: 20,
      deliveryFee: 200,
      isOpen: true,
    };

    try {
      setSubmitting(true);
      let activeRestaurantId = restaurantId;
      let nextApproved = isApproved;

      if (activeRestaurantId) {
        await api.patch(`/restaurants/${activeRestaurantId}`, shopPayload);
      } else {
        const res = await api.post('/restaurants', shopPayload);
        const created = res.data?.restaurant || res.data;
        activeRestaurantId = created?._id;
        nextApproved = Boolean(created?.isApproved);
        setRestaurantId(activeRestaurantId);
        setIsApproved(nextApproved);
      }

      if (activeRestaurantId && menuItems.length > 0) {
        const updatedList = [];
        for (const item of menuItems) {
          const itemPayload = {
            name: item.name,
            price: item.price,
            category: item.category,
            description: item.description,
            image: item.image,
            isAvailable: true,
          };

          if (item._id) {
            await api.patch(
              `/restaurants/${activeRestaurantId}/menu/${item._id}`,
              itemPayload
            );
            updatedList.push(item);
          } else {
            const createdItemRes = await api.post(
              `/restaurants/${activeRestaurantId}/menu`,
              itemPayload
            );
            const saved = createdItemRes.data?.item || createdItemRes.data;
            updatedList.push({ ...item, _id: saved?._id });
          }
        }
        setMenuItems(updatedList);
      }

      setShopPhoto(mainPhoto);
      setViewMode(nextApproved ? 'approved' : 'pending');
    } catch (err) {
      Alert.alert(
        'Erreur d’envoi',
        err?.response?.data?.message ||
          err?.message ||
          'Vérifiez votre connexion puis réessayez.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (viewMode === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={ORANGE} />
      </View>
    );
  }

  // --- PENDING / APPROVED SCREEN ---
  if (viewMode === 'pending' || viewMode === 'approved') {
    const approved = viewMode === 'approved';
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <View style={styles.topBar}>
          {canGoBackScreen ? (
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => navigation.goBack()}
            >
              <Text style={styles.iconBtnText}>←</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 40 }} />
          )}
          <Text style={styles.topBarTitle}>{shopName || 'Ma Boutique'}</Text>
          {!canGoBackScreen ? (
            <TouchableOpacity style={styles.logoutPill} onPress={logout}>
              <Text style={styles.logoutPillText}>Quitter</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>

        <ScrollView contentContainerStyle={styles.statusContainer}>
          <View style={styles.statusCard}>
            <Text style={styles.statusEmoji}>{approved ? '🎉' : '⏳'}</Text>
            <Text style={styles.statusTitle}>
              {approved ? 'Boutique validée !' : 'En attente de validation'}
            </Text>
            <Text style={styles.statusSubtitle}>
              {approved
                ? `Votre boutique est visible par les clients sur Fort4Food${
                    city ? ` (${city})` : ''
                  }. Vous pouvez gérer vos commandes.`
                : 'Merci ! Votre boutique et votre menu ont bien été envoyés. L’équipe Fort4Food valide votre compte très bientôt.'}
            </Text>
            <Text style={styles.arBanner}>
              {approved
                ? 'مطعمك مفعّل وظاهر للزبائن الآن، يمكنك متابعة طلباتك من الزر أدناه.'
                : 'تم إرسال معلومات مطعمك بنجاح، يرجى انتظار موافقة الإدارة ثم الضغط على تحديث.'}
            </Text>

            <View style={styles.miniSummary}>
              <Text style={styles.miniSummaryText}>🏪 {shopName}</Text>
              <Text style={styles.miniSummaryText}>
                📋 {menuItems.length} article(s) au menu
              </Text>
              <Text style={styles.miniSummaryText}>
                📍 {address}
                {city ? ` (${city})` : ''}
              </Text>
            </View>

            {approved && (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => {
                  const ok = safeNavigate(navigation, 'Ops');
                  if (!ok) {
                    Alert.alert(
                      'Info',
                      'L’écran Commandes n’est pas disponible sur ce compte.'
                    );
                  }
                }}
              >
                <Text style={styles.primaryBtnText}>Voir mes commandes →</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={approved ? styles.secondaryBtn : styles.primaryBtn}
              onPress={loadExistingShop}
            >
              <Text
                style={
                  approved ? styles.secondaryBtnText : styles.primaryBtnText
                }
              >
                Actualiser le statut
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => {
                setStep(1);
                setViewMode('wizard');
              }}
            >
              <Text style={styles.secondaryBtnText}>
                Modifier ma boutique / mon menu
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // --- WIZARD FLOW ---
  const progressPercent = (step / TOTAL_STEPS) * 100;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.topBar}>
        {step > 1 || canGoBackScreen || restaurantId ? (
          <TouchableOpacity style={styles.iconBtn} onPress={handleBack}>
            <Text style={styles.iconBtnText}>←</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 40 }} />
        )}

        <Text style={styles.stepIndicator}>
          Étape {step} sur {TOTAL_STEPS}
        </Text>

        {!canGoBackScreen ? (
          <TouchableOpacity style={styles.logoutPill} onPress={logout}>
            <Text style={styles.logoutPillText}>Quitter</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.wizardScroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* STEP 1: SHOP NAME + MAIN COVER PHOTO */}
          {step === 1 && (
            <View style={styles.stepCard}>
              <Text style={styles.bigQuestion}>
                Bienvenue sur Fort4Food 👋{'\n'}Quel est le nom de votre
                restaurant ou boutique ?
              </Text>
              <Text style={styles.helperText}>
                Ce nom et cette photo seront affichés aux clients sur la page
                d’accueil.
              </Text>
              <Text style={styles.arStepHint}>
                اكتب اسم مطعمك واختر صورة واضحة تجذب الزبائن
              </Text>

              <TextInput
                style={styles.bigInput}
                placeholder="Ex: Pizzeria El Bahdja, Matcha House..."
                placeholderTextColor="#A1A1AA"
                value={shopName}
                onChangeText={setShopName}
              />

              <Text style={styles.label}>Photo principale de la boutique</Text>
              <TouchableOpacity
                style={[styles.photoPicker, { height: 155 }]}
                onPress={handlePickShopPhoto}
              >
                {shopPhoto ? (
                  <Image
                    source={{ uri: shopPhoto }}
                    style={styles.photoPreview}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.photoPlaceholder}>
                    <Text style={{ fontSize: 30 }}>🏪</Text>
                    <Text style={styles.photoPlaceholderText}>
                      Choisir la photo de couverture (16:9)
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* STEP 2: SHOP TYPE */}
          {step === 2 && (
            <View style={styles.stepCard}>
              <Text style={styles.bigQuestion}>
                Que vendez-vous dans « {shopName} » ?
              </Text>
              <Text style={styles.helperText}>
                Choisissez une ou plusieurs catégories.
              </Text>
              <Text style={styles.arStepHint}>
                اختر نوع الأكل أو المشروبات التي تقدمها في مطعمك
              </Text>

              <View style={styles.chipsWrap}>
                {SHOP_TYPES.map((type) => {
                  const active = selectedTypes.includes(type.id);
                  return (
                    <TouchableOpacity
                      key={type.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => toggleShopType(type.id)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {type.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Autre spécialité (optionnel)</Text>
              <TextInput
                style={styles.input}
                placeholder="Ex: Bubble Tea, Gaufres, Smoothies..."
                placeholderTextColor="#A1A1AA"
                value={customType}
                onChangeText={setCustomType}
              />
            </View>
          )}

          {/* STEP 3: PHONE, GPS, CITY & ADDRESS */}
          {step === 3 && (
            <View style={styles.stepCard}>
              <Text style={styles.bigQuestion}>
                Comment vous contacter et vous trouver ?
              </Text>
              <Text style={styles.helperText}>
                Appuyez sur le bouton GPS quand vous êtes dans votre boutique :
                la ville et la position seront détectées automatiquement.
              </Text>
              <Text style={styles.arStepHint}>
                اضغط على زر GPS وأنت داخل المطعم ليصل إليك الموصل والزبائن بدقة
              </Text>

              <TouchableOpacity
                style={[styles.gpsBtn, coords && styles.gpsBtnSuccess]}
                onPress={handleDetectGPS}
                disabled={locating}
              >
                {locating ? (
                  <ActivityIndicator color={ORANGE} />
                ) : (
                  <>
                    <Text style={styles.gpsEmoji}>{coords ? '✅' : '📍'}</Text>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.gpsTitle,
                          coords && styles.gpsTitleSuccess,
                        ]}
                      >
                        {coords
                          ? 'Position GPS enregistrée'
                          : 'Utiliser ma position GPS *'}
                      </Text>
                      <Text style={styles.gpsSub}>
                        {coords
                          ? `${city || 'Position détectée'} • Appuyer pour actualiser`
                          : 'Obligatoire pour apparaître chez les clients proches'}
                      </Text>
                    </View>
                  </>
                )}
              </TouchableOpacity>

              <Text style={styles.label}>Numéro de téléphone * • رقم الهاتف</Text>
              <TextInput
                style={styles.bigInput}
                placeholder="05 / 06 / 07 ..."
                placeholderTextColor="#A1A1AA"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
              />

              <Text style={styles.label}>Ville * • المدينة</Text>
              <TextInput
                style={styles.bigInput}
                placeholder="Détectée par GPS (ex: Aïn Beïda, Constantine...)"
                placeholderTextColor="#A1A1AA"
                value={city}
                onChangeText={setCity}
              />

              <Text style={styles.label}>Adresse / Repère * • العنوان أو الحي</Text>
              <TextInput
                style={[
                  styles.bigInput,
                  { minHeight: 84, textAlignVertical: 'top' },
                ]}
                placeholder="Quartier, rue ou repère connu..."
                placeholderTextColor="#A1A1AA"
                multiline
                value={address}
                onChangeText={setAddress}
              />
            </View>
          )}

          {/* STEP 4: ADD MENU */}
          {step === 4 && (
            <View>
              <Text style={styles.bigQuestion}>Ajoutez votre menu</Text>
              <Text style={styles.helperText}>
                Ajoutez vos plats, boissons ou desserts avec leur prix en DA.
              </Text>
              <Text style={styles.arStepHint}>
                أضف أطباقك بالأسعار الحقيقية بالدينار (دج)
              </Text>

              <TouchableOpacity
                style={styles.bigAddBtn}
                onPress={openAddItemModal}
              >
                <Text style={styles.bigAddPlus}>+</Text>
                <Text style={styles.bigAddText}>
                  Ajouter un article au menu
                </Text>
              </TouchableOpacity>

              {menuItems.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyText}>
                    Aucun article ajouté pour le moment.
                  </Text>
                  <Text style={styles.emptyAr}>
                    لم تقم بإضافة أي طبق بعد — اضغط على الزر أعلاه
                  </Text>
                </View>
              ) : (
                menuItems.map((item, idx) => (
                  <View key={item.localId} style={styles.menuCard}>
                    {item.image ? (
                      <Image
                        source={{ uri: item.image }}
                        style={styles.menuPhoto}
                      />
                    ) : (
                      <View style={styles.menuPhotoPlaceholder}>
                        <Text style={{ fontSize: 24 }}>🍽️</Text>
                      </View>
                    )}

                    <View style={styles.menuCardInfo}>
                      <Text style={styles.menuCardName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.menuCardCat}>{item.category}</Text>
                      <Text style={styles.menuCardPrice}>{item.price} DA</Text>

                      <View style={styles.menuCardActions}>
                        <TouchableOpacity
                          style={styles.editBtn}
                          onPress={() => openEditItemModal(idx)}
                        >
                          <Text style={styles.editBtnText}>Modifier</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.deleteBtn}
                          onPress={() => handleDeleteItem(idx)}
                        >
                          <Text style={styles.deleteBtnText}>Supprimer</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                ))
              )}
            </View>
          )}

          {/* STEP 5: SUMMARY */}
          {step === 5 && (
            <View>
              <Text style={styles.bigQuestion}>Vérifiez votre boutique ✅</Text>
              <Text style={styles.helperText}>
                Tout est bon ? Appuyez sur « Envoyer » pour enregistrer.
              </Text>
              <Text style={styles.arStepHint}>
                راجع معلوماتك جيداً ثم اضغط على « Envoyer » للإرسال والموافقة
              </Text>

              {shopPhoto ? (
                <Image
                  source={{ uri: shopPhoto }}
                  style={styles.summaryCover}
                  resizeMode="cover"
                />
              ) : null}

              <View style={styles.summaryCard}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Nom</Text>
                  <Text style={styles.summaryValue}>{shopName}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Type</Text>
                  <Text style={styles.summaryValue}>
                    {getFinalCategories().join(', ')}
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Téléphone</Text>
                  <Text style={styles.summaryValue}>{phone}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Adresse</Text>
                  <Text style={styles.summaryValue}>
                    {address}
                    {city ? ` (${city})` : ''}
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>GPS</Text>
                  <Text style={styles.summaryValue}>
                    {coords ? '✅ Position exacte enregistrée' : '⚠️ Non défini'}
                  </Text>
                </View>
                <View style={[styles.summaryRow, { borderBottomWidth: 0 }]}>
                  <Text style={styles.summaryLabel}>Menu</Text>
                  <Text style={styles.summaryValue}>
                    {menuItems.length} article(s)
                  </Text>
                </View>
              </View>

              {menuItems.slice(0, 4).map((item) => (
                <View key={item.localId} style={styles.miniItemRow}>
                  <Text style={styles.miniItemName}>{item.name}</Text>
                  <Text style={styles.miniItemPrice}>{item.price} DA</Text>
                </View>
              ))}
              {menuItems.length > 4 && (
                <Text style={styles.moreItemsText}>
                  + {menuItems.length - 4} autre(s) article(s)
                </Text>
              )}
            </View>
          )}
        </ScrollView>

        <View style={styles.bottomBar}>
          {step < TOTAL_STEPS ? (
            <TouchableOpacity style={styles.primaryBtn} onPress={handleNext}>
              <Text style={styles.primaryBtnText}>Suivant →</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleSubmitAll}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Envoyer</Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>

      {/* STEP 4 MODAL */}
      <Modal
        visible={itemModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setItemModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingIndex !== null
                  ? 'Modifier l’article'
                  : 'Nouvel article'}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  resetItemForm();
                  setItemModalVisible(false);
                }}
              >
                <Text style={styles.closeText}>Fermer</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.arStepHint}>
                أضف صورة واضحة واكتب اسم الطبق وسعره الحقيقي بالدينار
              </Text>

              <TouchableOpacity
                style={styles.photoPicker}
                onPress={handlePickPhoto}
              >
                {itemPhoto ? (
                  <Image
                    source={{ uri: itemPhoto }}
                    style={styles.photoPreview}
                  />
                ) : (
                  <View style={styles.photoPlaceholder}>
                    <Text style={{ fontSize: 26 }}>📷</Text>
                    <Text style={styles.photoPlaceholderText}>
                      Ajouter une photo (optionnel)
                    </Text>
                  </View>
                )}
              </TouchableOpacity>

              <Text style={styles.label}>Nom de l’article * • اسم الطبق</Text>
              <TextInput
                style={styles.input}
                placeholder="Ex: Pizza Margherita, Tacos, Iced Matcha..."
                placeholderTextColor="#A1A1AA"
                value={itemName}
                onChangeText={setItemName}
              />

              <Text style={styles.label}>Prix (en DA) * • السعر بالدينار</Text>
              <TextInput
                style={styles.input}
                placeholder="Ex: 450"
                placeholderTextColor="#A1A1AA"
                keyboardType="numeric"
                value={itemPrice}
                onChangeText={setItemPrice}
              />

              <Text style={styles.label}>Catégorie • التصنيف</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginVertical: 6 }}
              >
                {MENU_CATEGORIES.map((cat) => {
                  const active = itemCategory === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      style={[styles.smallChip, active && styles.chipActive]}
                      onPress={() => setItemCategory(cat)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.label}>
                Description (optionnel) • المكونات (اختياري)
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Ingrédients, taille..."
                placeholderTextColor="#A1A1AA"
                value={itemDescription}
                onChangeText={setItemDescription}
              />

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => saveModalItem(false)}
                >
                  <Text style={styles.primaryBtnText}>Enregistrer</Text>
                </TouchableOpacity>

                {editingIndex === null && (
                  <TouchableOpacity
                    style={styles.secondaryBtn}
                    onPress={() => saveModalItem(true)}
                  >
                    <Text style={styles.secondaryBtnText}>
                      + Ajouter un autre
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: BG,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: CARD,
  },
  topBarTitle: { fontSize: 17, fontWeight: '700', color: TEXT },
  stepIndicator: { fontSize: 14, fontWeight: '700', color: MUTED },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F4F4F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconBtnText: { fontSize: 20, fontWeight: '700', color: TEXT },
  logoutPill: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  logoutPillText: { color: '#B91C1C', fontWeight: '700', fontSize: 12 },
  progressTrack: { height: 6, backgroundColor: '#E4E4E7', width: '100%' },
  progressFill: { height: '100%', backgroundColor: ORANGE },
  wizardScroll: { padding: 18, paddingBottom: 32 },
  stepCard: {
    backgroundColor: CARD,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: BORDER,
  },
  bigQuestion: {
    fontSize: 23,
    fontWeight: '800',
    color: TEXT,
    lineHeight: 31,
    marginBottom: 8,
  },
  helperText: {
    fontSize: 14,
    color: MUTED,
    marginBottom: 10,
    lineHeight: 20,
  },
  arStepHint: {
    fontSize: 12.5,
    color: '#9A3412',
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    marginBottom: 14,
    lineHeight: 19,
  },
  arBanner: {
    fontSize: 13,
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
  },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFF7ED',
    borderWidth: 1.5,
    borderColor: ORANGE,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  gpsBtnSuccess: {
    backgroundColor: '#F0FDF4',
    borderColor: '#16A34A',
  },
  gpsEmoji: { fontSize: 24 },
  gpsTitle: { fontSize: 15, fontWeight: '800', color: ORANGE },
  gpsTitleSuccess: { color: '#15803D' },
  gpsSub: { fontSize: 12, color: MUTED, marginTop: 2 },
  bigInput: {
    backgroundColor: BG,
    borderWidth: 1.5,
    borderColor: BORDER,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
    fontSize: 17,
    color: TEXT,
    marginBottom: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: TEXT,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: BG,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: TEXT,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 99,
    backgroundColor: '#F4F4F5',
    borderWidth: 1.5,
    borderColor: BORDER,
  },
  smallChip: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 99,
    backgroundColor: '#F4F4F5',
    borderWidth: 1.5,
    borderColor: BORDER,
    marginRight: 8,
  },
  chipActive: { backgroundColor: '#FFF7ED', borderColor: ORANGE },
  chipText: { fontSize: 14, fontWeight: '600', color: TEXT },
  chipTextActive: { color: ORANGE, fontWeight: '700' },
  bigAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF7ED',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: ORANGE,
    borderRadius: 16,
    paddingVertical: 20,
    marginBottom: 16,
    gap: 10,
  },
  bigAddPlus: { fontSize: 28, fontWeight: '800', color: ORANGE, lineHeight: 30 },
  bigAddText: { fontSize: 16, fontWeight: '700', color: ORANGE },
  emptyBox: {
    backgroundColor: CARD,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: BORDER,
  },
  emptyText: { color: MUTED, fontSize: 14 },
  emptyAr: { color: ORANGE, fontSize: 12.5, marginTop: 6, textAlign: 'center' },
  menuCard: {
    flexDirection: 'row',
    backgroundColor: CARD,
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: BORDER,
    gap: 12,
  },
  menuPhoto: { width: 82, height: 82, borderRadius: 12, backgroundColor: '#F4F4F5' },
  menuPhotoPlaceholder: {
    width: 82,
    height: 82,
    borderRadius: 12,
    backgroundColor: '#FFF7ED',
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuCardInfo: { flex: 1, justifyContent: 'space-between' },
  menuCardName: { fontSize: 16, fontWeight: '700', color: TEXT },
  menuCardCat: { fontSize: 12, color: MUTED, marginTop: 2 },
  menuCardPrice: { fontSize: 15, fontWeight: '800', color: ORANGE, marginTop: 4 },
  menuCardActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  editBtn: {
    backgroundColor: '#F4F4F5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  editBtnText: { fontSize: 12, fontWeight: '700', color: TEXT },
  deleteBtn: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  deleteBtnText: { fontSize: 12, fontWeight: '700', color: '#B91C1C' },
  summaryCover: {
    width: '100%',
    height: 140,
    borderRadius: 16,
    marginBottom: 12,
    backgroundColor: '#E4E4E7',
  },
  summaryCard: {
    backgroundColor: CARD,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 14,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
    gap: 12,
  },
  summaryLabel: { fontSize: 14, color: MUTED, fontWeight: '600' },
  summaryValue: {
    fontSize: 14,
    color: TEXT,
    fontWeight: '700',
    flex: 1,
    textAlign: 'right',
  },
  miniItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: CARD,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: BORDER,
  },
  miniItemName: { fontSize: 14, fontWeight: '600', color: TEXT },
  miniItemPrice: { fontSize: 14, fontWeight: '700', color: ORANGE },
  moreItemsText: { textAlign: 'center', color: MUTED, fontSize: 13, marginTop: 4 },
  bottomBar: {
    padding: 16,
    backgroundColor: CARD,
    borderTopWidth: 1,
    borderTopColor: BORDER,
  },
  primaryBtn: {
    backgroundColor: ORANGE,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  secondaryBtn: {
    backgroundColor: '#FFF7ED',
    borderWidth: 1.5,
    borderColor: '#FDBA74',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 10,
  },
  secondaryBtnText: { color: ORANGE, fontSize: 15, fontWeight: '700' },
  statusContainer: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  statusCard: {
    backgroundColor: CARD,
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: BORDER,
  },
  statusEmoji: { fontSize: 48, textAlign: 'center', marginBottom: 12 },
  statusTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: TEXT,
    textAlign: 'center',
    marginBottom: 8,
  },
  statusSubtitle: {
    fontSize: 14,
    color: MUTED,
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 12,
  },
  miniSummary: {
    backgroundColor: BG,
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
    gap: 6,
  },
  miniSummaryText: { fontSize: 14, fontWeight: '600', color: TEXT },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: CARD,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: TEXT },
  closeText: { fontSize: 15, color: MUTED, fontWeight: '600' },
  photoPicker: {
    height: 110,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: BORDER,
    backgroundColor: BG,
    marginBottom: 8,
  },
  photoPreview: { width: '100%', height: '100%' },
  photoPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  photoPlaceholderText: { fontSize: 13, color: MUTED, fontWeight: '600' },
  modalButtons: { marginTop: 18, paddingBottom: 12 },
});