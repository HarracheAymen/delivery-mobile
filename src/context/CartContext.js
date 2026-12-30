import React, { createContext, useContext, useMemo, useState } from 'react';
import { Alert } from 'react-native';

const SERVICE_FEE_RATE = 0.1;
const SERVICE_FEE_CAP = 250;
const DEFAULT_DELIVERY_FEE = 200;

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [restaurant, setRestaurant] = useState(null);
  const [items, setItems] = useState([]);

  const getId = (obj) => obj?._id || obj?.id;

  const addItem = (targetRestaurant, menuItem) => {
    const itemId = getId(menuItem);
    const restId = getId(targetRestaurant);

    if (restaurant && items.length > 0 && getId(restaurant) !== restId) {
      Alert.alert(
        'Nouveau panier ?',
        `Votre panier contient déjà des plats de "${restaurant.name}". Voulez-vous le remplacer par "${targetRestaurant.name}" ?`,
        [
          { text: 'Annuler', style: 'cancel' },
          {
            text: 'Remplacer',
            style: 'destructive',
            onPress: () => {
              setRestaurant(targetRestaurant);
              setItems([{ menuItem, quantity: 1 }]);
            },
          },
        ]
      );
      return;
    }

    setRestaurant(targetRestaurant);
    setItems((prev) => {
      const idx = prev.findIndex((entry) => getId(entry.menuItem) === itemId);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = { ...updated[idx], quantity: updated[idx].quantity + 1 };
        return updated;
      }
      return [...prev, { menuItem, quantity: 1 }];
    });
  };

  const decrementItem = (menuItemId) => {
    setItems((prev) => {
      const updated = prev
        .map((entry) =>
          getId(entry.menuItem) === menuItemId
            ? { ...entry, quantity: entry.quantity - 1 }
            : entry
        )
        .filter((entry) => entry.quantity > 0);

      if (updated.length === 0) setRestaurant(null);
      return updated;
    });
  };

  const clearCart = () => {
    setItems([]);
    setRestaurant(null);
  };

  const getItemQuantity = (menuItemId) => {
    const match = items.find((entry) => getId(entry.menuItem) === menuItemId);
    return match ? match.quantity : 0;
  };

  const totals = useMemo(() => {
    const totalItems = items.reduce((sum, entry) => sum + entry.quantity, 0);
    const subtotal = items.reduce(
      (sum, entry) => sum + Number(entry.menuItem.price || 0) * entry.quantity,
      0
    );
    const serviceFee =
      items.length > 0 ? Math.min(Math.round(subtotal * SERVICE_FEE_RATE), SERVICE_FEE_CAP) : 0;
    const rawDelivery = Number(restaurant?.deliveryFee ?? DEFAULT_DELIVERY_FEE);
    const deliveryFee =
      items.length > 0
        ? Number.isFinite(rawDelivery) && rawDelivery > 0
          ? rawDelivery
          : DEFAULT_DELIVERY_FEE
        : 0;

    return {
      totalItems,
      subtotal,
      serviceFee,
      deliveryFee,
      total: subtotal + serviceFee + deliveryFee,
    };
  }, [items, restaurant]);

  return (
    <CartContext.Provider
      value={{
        restaurant,
        items,
        addItem,
        decrementItem,
        clearCart,
        getItemQuantity,
        ...totals,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);