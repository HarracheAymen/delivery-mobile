export const ORDER_STEPS = [
  'PLACED',
  'PREPARING',
  'FOOD_READY',
  'PICKED_UP',
  'ARRIVED',
  'DELIVERED',
];

export const STATUS_META = {
  PLACED: {
    label: 'En attente d’un livreur',
    color: '#B45309',
    bg: '#FEF3C7',
    icon: 'time-outline',
  },
  PREPARING: {
    label: 'En préparation',
    color: '#1D4ED8',
    bg: '#DBEAFE',
    icon: 'flame-outline',
  },
  FOOD_READY: {
    label: 'Prête en cuisine',
    color: '#6D28D9',
    bg: '#EDE9FE',
    icon: 'bag-check-outline',
  },
  PICKED_UP: {
    label: 'Récupérée par le livreur',
    color: '#0F766E',
    bg: '#CCFBF1',
    icon: 'bicycle-outline',
  },
  ARRIVED: {
    label: 'Livreur arrivé',
    color: '#047857',
    bg: '#D1FAE5',
    icon: 'location-outline',
  },
  DELIVERED: {
    label: 'Livrée',
    color: '#15803D',
    bg: '#DCFCE7',
    icon: 'checkmark-circle-outline',
  },
  CANCELLED: {
    label: 'Annulée',
    color: '#B91C1C',
    bg: '#FEE2E2',
    icon: 'close-circle-outline',
  },
};

// Kitchen only moves PREPARING -> FOOD_READY (PREPARING starts when a courier accepts)
export const NEXT_KITCHEN_ACTION = {
  PREPARING: { nextStatus: 'FOOD_READY', label: 'Marquer prête', color: '#6D28D9' },
};

// Courier accepts PLACED via PATCH /accept, then advances the remaining statuses via PATCH /status
export const NEXT_COURIER_ACTION = {
  PLACED: { type: 'accept', label: 'Accepter la course', color: '#1D4ED8' },
  FOOD_READY: { type: 'status', nextStatus: 'PICKED_UP', label: 'Récupérer la commande', color: '#0F766E' },
  PICKED_UP: { type: 'status', nextStatus: 'ARRIVED', label: 'Je suis arrivé', color: '#047857' },
  ARRIVED: { type: 'status', nextStatus: 'DELIVERED', label: 'Confirmer la livraison', color: '#15803D' },
};

export const getStatusMeta = (status) =>
  STATUS_META[status] || {
    label: status || 'Inconnu',
    color: '#4B5563',
    bg: '#F3F4F6',
    icon: 'help-circle-outline',
  };

export const formatDZD = (amount) => `${Number(amount || 0).toFixed(0)} DZD`;

export const formatAddress = (address) => {
  if (!address) return '';
  if (typeof address === 'string') return address;
  return [address.label, address.landmark].filter(Boolean).join(' — ');
};

export const formatRestaurantAddress = (restaurant) => {
  if (!restaurant) return '';
  if (restaurant.addressDetails) {
    return [restaurant.addressDetails.streetOrLandmark, restaurant.addressDetails.city]
      .filter(Boolean)
      .join(', ');
  }
  return restaurant.address || restaurant.categories?.join(' • ') || 'Aïn Beïda';
};

export const getOrderTotal = (order) =>
  order?.pricing?.totalAmount ?? order?.totalAmount ?? order?.total ?? 0;

export const extractList = (data, keys = []) => {
  if (Array.isArray(data)) return data;
  for (const key of keys) {
    if (Array.isArray(data?.[key])) return data[key];
  }
  if (Array.isArray(data?.data)) return data.data;
  return [];
};