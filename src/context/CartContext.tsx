import React, { createContext, useContext, useState, useEffect } from 'react';
import { CartItem, MenuItem } from '../types';
import { isDatabaseMenuId } from '../lib/menuIdentity';

const readSavedCart = (): { items: CartItem[]; notice: string } => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem('dp_cart_items') || '[]');
    if (!Array.isArray(saved)) throw new Error('Invalid basket');
    const items = saved.filter(line => isDatabaseMenuId(line?.menuItem?.id) && Number.isInteger(line.quantity) && line.quantity > 0 && Number.isFinite(line.menuItem.price) && line.menuItem.price >= 0);
    return { items, notice: items.length !== saved.length ? 'Outdated basket items were removed. Please select them again from the current menu.' : '' };
  } catch {
    return { items: [], notice: 'Your saved basket could not be restored. Please select items from the current menu.' };
  }
};

interface CartContextType {
  items: CartItem[];
  cartNotice: string;
  addToCart: (menuItem: MenuItem, quantity?: number) => void;
  removeFromCart: (menuItemId: string) => void;
  updateQuantity: (menuItemId: string, quantity: number) => void;
  clearCart: () => void;
  orderNotes: string;
  setOrderNotes: (notes: string) => void;
  itemCount: number;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [restoredCart] = useState(() => typeof window === 'undefined' ? { items: [], notice: '' } : readSavedCart());
  const [items, setItems] = useState<CartItem[]>(restoredCart.items);
  const [cartNotice, setCartNotice] = useState(restoredCart.notice);

  const [orderNotes, setOrderNotes] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem('dp_cart_notes') || '';
  });

  useEffect(() => {
    const normalized = items.flatMap(line => {
      if (line.menuItem.offerType !== 'ADDON') return [line];
      const parent = items.find(candidate => candidate.menuItem.id === line.menuItem.parentItemId);
      if (!parent) return [];
      return [{ ...line, quantity: Math.min(line.quantity, parent.quantity) }];
    });
    if (JSON.stringify(normalized) !== JSON.stringify(items)) { setItems(normalized); return; }
    localStorage.setItem('dp_cart_items', JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    localStorage.setItem('dp_cart_notes', orderNotes);
  }, [orderNotes]);

  const addToCart = (menuItem: MenuItem, quantity = 1) => {
    if (!isDatabaseMenuId(menuItem.id)) {
      setCartNotice('This item is outdated. Please reload the menu and select it again.');
      return;
    }
    if (!Number.isInteger(quantity) || quantity <= 0) return;
    setItems(prev => {
      const existing = prev.find(i => i.menuItem.id === menuItem.id);
      if (existing) {
        return prev.map(i =>
          i.menuItem.id === menuItem.id
            ? { ...i, quantity: i.quantity + quantity }
            : i
        );
      }
      return [...prev, { menuItem, quantity }];
    });
  };

  const removeFromCart = (menuItemId: string) => {
    setItems(prev => prev.filter(i => i.menuItem.id !== menuItemId));
  };

  const updateQuantity = (menuItemId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(menuItemId);
      return;
    }
    setItems(prev =>
      prev.map(i =>
        i.menuItem.id === menuItemId ? { ...i, quantity } : i
      )
    );
  };

  const clearCart = () => {
    setItems([]);
    setOrderNotes('');
  };

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce((sum, item) => sum + item.menuItem.price * item.quantity, 0);
  const taxAmount = Math.round(subtotal * 0.05 * 100) / 100; // 5% GST
  const totalAmount = subtotal + taxAmount;

  return (
    <CartContext.Provider
      value={{
        items,
        cartNotice,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        orderNotes,
        setOrderNotes,
        itemCount,
        subtotal,
        taxAmount,
        totalAmount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
