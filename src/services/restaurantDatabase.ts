import menuWebp from './menuWebp.json';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Order, Category, MenuItem, AuditLog } from '../types';
import menuPhotos from './menuPhotos.json';

function requireDatabase() {
  if (!isSupabaseConfigured) throw new Error('Connect Supabase to load reports and restaurant settings.');
}

export interface OperationalSettings {
  restaurant_name: string;
  home_content: Record<string, string>;
  opening_hours: string;
  tagline: string;
  tagline_kn: string;
  address: string;
  phone: string;
  upi_vpa: string;
  token_prefix: string;
  gst_rate: number;
  thermal_width: '80mm' | '58mm';
}

function mapDatabaseOrder(row: any, items = row.order_items || row.items || []): Order {
  return {
    id: row.id,
    tokenNumber: row.token_number,
    tokenDate: row.token_date,
    trackingToken: row.tracking_token,
    customerId: row.customer_id || undefined,
    customerName: row.customer_name,
    customerMobile: row.customer_mobile,
    orderType: row.order_type,
    tableNumber: row.table_number || undefined,
    subtotal: Number(row.subtotal),
    taxAmount: Number(row.tax_amount),
    parcelCharge: Number(row.parcel_charge || 0),
    totalAmount: Number(row.total_amount),
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    orderStatus: row.order_status,
    notes: row.notes || undefined,
    estimatedPrepTimeMinutes: row.estimated_prep_time_minutes || 10,
    items: items.map((item: any) => ({
      id: item.id,
      menuItemId: item.menu_item_id || '',
      name: item.item_name,
      nameKn: item.item_name_kn || undefined,
      quantity: item.quantity,
      unitPrice: Number(item.unit_price),
      totalPrice: Number(item.total_price),
    })),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function loadReportOrders(): Promise<Order[]> {
  requireDatabase();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const orders: Order[] = [];
  // Explicit pagination avoids the Supabase default 1,000-row response limit.
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from('orders')
      .select('*, order_items(*)').gte('created_at', today + 'T00:00:00+05:30')
      .not('token_number', 'like', 'TEST-%').order('created_at', { ascending: false })
      .order('id').range(offset, offset + 499);
    if (error) throw error;
    orders.push(...(data || []).map((row: any) => mapDatabaseOrder(row)));
    if (!data || data.length < 500) return orders;
  }
}

export async function loadRestaurantSettings(): Promise<OperationalSettings> {
  requireDatabase();
  const { data, error } = await supabase.from('restaurant_settings').select('*').eq('id', 1).single();
  if (error) throw error;
  return { ...data, gst_rate: Number(data.gst_rate) };
}

export async function saveRestaurantSettings(settings: OperationalSettings) {
  requireDatabase();
  const { error } = await supabase.rpc('save_restaurant_settings', { p_settings: settings });
  if (error) throw error;
}

export type SalesReportRange = 'TODAY' | 'WEEK' | 'MONTH' | 'ALL' | 'CUSTOM';
export interface SalesReport {
  monthlySales: SalesReport['dailySales'];
  dailySales: { date: string; orders: number; paid_orders: number; revenue: number; cash: number; upi: number }[];
  totalRevenue: number;
  totalOrdersCount: number;
  paidOrdersCount: number;
  aov: number;
  cashTotal: number;
  upiTotal: number;
  itemSales: { name: string; quantity: number; revenue: number; share: number }[];
  orders: Order[];
}
export async function loadSalesReport(range: SalesReportRange, startDate?: string, endDate?: string): Promise<SalesReport> {
  requireDatabase();
  const { data, error } = await supabase.rpc('get_sales_report', { p_range: range, p_start_date: range === 'CUSTOM' ? startDate : null, p_end_date: range === 'CUSTOM' ? endDate : null });
  if (error) throw error;
  return { ...data, orders: (data.orders || []).map((row: any) => mapDatabaseOrder(row)) };
}

// Share a short-lived public response across home/menu navigation. Admin reads always bypass it.
let publicMenu: { until: number; request: ReturnType<typeof readMenu> } | undefined;
export function loadHomeMenu(includeHidden = false) {
  if (includeHidden) return readMenu(true);
  if (publicMenu && Date.now() < publicMenu.until) return publicMenu.request;
  const request = readMenu(false);
  publicMenu = { until: Date.now() + 25000, request };
  request.catch(() => { if (publicMenu?.request === request) publicMenu = undefined; });
  return request;
}

async function readMenu(includeHidden: boolean): Promise<{ categories: Category[]; menuItems: MenuItem[] }> {
  requireDatabase();
  const readAll = async (table: string, column: string) => {
    const rows: any[] = [];
    for (let offset = 0; ; offset += 500) {
      const query = supabase.from(table).select('*').order(column);
      if (table === 'menu_items') query.order('name');
      const { data, error } = await query.order(table === 'menu_offer_components' ? 'menu_item_id' : 'id').range(offset, offset + 499);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < 500) return rows;
    }
  };
  const [categories, menuItems, components, catalogResult] = await Promise.all([
    readAll('categories', 'display_order'), readAll('menu_items', 'display_order'), readAll('menu_offer_components', 'offer_id'),
    includeHidden ? Promise.resolve({ data: null, error: null }) : supabase.rpc('get_current_menu_catalog'),
  ]);
  if (catalogResult.error) throw catalogResult.error;
  if (!includeHidden) {
    const photos: Record<string, string> = menuPhotos;
    for (const item of menuItems) {
      const original = Object.hasOwn(photos, item.image_url) ? photos[item.image_url] : item.image_url;
      const path = original?.replace(/^https:\/\/guru\.dattaprasada\.shop\//, '/');
      item.image_url = Object.hasOwn(menuWebp, path) ? menuWebp[path as keyof typeof menuWebp] : original;
    }
  }
  const catalogIds = new Set<string>(catalogResult.data || []);
  const ordinaryAvailable = (id: string) => menuItems.some(item => item.id === id && item.available && categories.some(category => category.id === item.category_id && category.active));
  const offerAvailable = (item: any) => !item.offer_type || (
    components.some(component => component.offer_id === item.id) &&
    components.filter(component => component.offer_id === item.id).every(component => ordinaryAvailable(component.menu_item_id)) &&
    (item.offer_type !== 'ADDON' || ordinaryAvailable(item.parent_item_id))
  );
  return {
    categories: categories.filter(c => includeHidden || c.active).map(c => ({
      id: c.id, name: c.name, nameKn: c.name_kn, description: c.description,
      displayOrder: c.display_order, active: c.active, createdAt: c.created_at,
    })),
    menuItems: menuItems.filter(m => includeHidden || (catalogIds.has(m.id) && m.available === true && offerAvailable(m) && categories.some(c => c.id === m.category_id && c.active === true))).map(m => ({
      displayOrder: Number(m.display_order || 0),
      catalogType: m.catalog_type || 'ALWAYS', catalogSessions: m.catalog_sessions || ['morning', 'evening'],
      festivalStart: m.festival_start || '', festivalEnd: m.festival_end || '',
      offerRegularPrice: m.offer_type ? components.filter(c => c.offer_id === m.id).reduce((sum, c) => sum + Number(menuItems.find(d => d.id === c.menu_item_id)?.price || 0) * c.quantity, 0) : undefined,
      offerType: m.offer_type || undefined, parentItemId: m.parent_item_id || undefined,
      id: m.id, categoryId: m.category_id, name: m.name, nameKn: m.name_kn,
      description: m.description || '', descriptionKn: m.description_kn || '',
      parcelCharge: Number(m.parcel_charge), packagingType: m.packaging_type,
      price: Number(m.price), imageUrl: m.image_url || (m.offer_type ? menuItems.find(d => d.id === components.find(c => c.offer_id === m.id)?.menu_item_id)?.image_url : '') || '', isVeg: m.is_veg,
      available: m.available, featured: m.featured, preparationTimeMinutes: m.preparation_time_minutes,
      createdAt: m.created_at, updatedAt: m.updated_at,
    })),
  };
}

export async function saveCategoryToDatabase(category: Category, existing: boolean) {
  requireDatabase();
  const row = {
    id: category.id, name: category.name, name_kn: category.nameKn,
    description: category.description || '', display_order: category.displayOrder, active: category.active,
  };
  const query = existing
    ? supabase.from('categories').update(row).eq('id', category.id)
    : supabase.from('categories').insert(row);
  const { error } = await query.select('id').single();
  if (error) throw error;
}
export async function deleteCategoryFromDatabase(id: string) {
  requireDatabase();
  const { count, error: lookupError } = await supabase.from('menu_items').select('id', { count: 'exact', head: true }).eq('category_id', id);
  if (lookupError) throw lookupError;
  if (count) throw new Error('This category contains dishes or offers. Move or delete them first, or hide the category instead.');
  const { data, error } = await supabase.from('categories').delete().eq('id', id).select('id');
  if (error?.code === '23503') throw new Error('This category is still in use. Move its dishes or offers before deleting it.');
  if (error) throw error;
  if (!data?.length) throw new Error('Category could not be deleted. It may have already been removed, or you do not have permission.');
}

export async function saveMenuItemToDatabase(item: MenuItem, existing: boolean) {
  requireDatabase();
  const row = {
    id: item.id, category_id: item.categoryId, name: item.name, name_kn: item.nameKn,
    description: item.description, description_kn: item.descriptionKn,
    parcel_charge: item.parcelCharge, packaging_type: item.packagingType,
    price: item.price, image_url: item.imageUrl, is_veg: item.isVeg,
    available: item.available, featured: item.featured, display_order: item.displayOrder ?? 0,
    catalog_type: item.catalogType || 'ALWAYS', catalog_sessions: item.catalogSessions || ['morning', 'evening'],
    festival_start: item.catalogType === 'FESTIVAL' ? item.festivalStart || null : null,
    festival_end: item.catalogType === 'FESTIVAL' ? item.festivalEnd || null : null,
    preparation_time_minutes: item.preparationTimeMinutes, updated_at: new Date().toISOString(),
  };
  const query = existing
    ? supabase.from('menu_items').update(row).eq('id', item.id)
    : supabase.from('menu_items').insert(row);
  const { error } = await query.select('id').single();
  if (error) throw error;
}
export async function deleteMenuItemFromDatabase(id: string) {
  requireDatabase();
  const { error } = await supabase.from('menu_items').delete().eq('id', id).select('id').single();
  if (error) throw error;
}
export async function setDatabaseItemAvailability(id: string, available: boolean) {
  requireDatabase();
  const { error } = await supabase.from('menu_items').update({ available, updated_at: new Date().toISOString() })
    .eq('id', id).select('id').single();
  if (error) throw error;
}

export async function loadDatabaseAuditLogs(page = 0, entity = 'ALL', search = ''): Promise<{ logs: AuditLog[]; total: number }> {
  requireDatabase();
  const pageSize = 50;
  let query = supabase.from('audit_logs').select('id,actor_id,actor_name,action,entity_type,entity_id,old_values,new_values,ip_address,created_at', { count: 'exact' });
  if (entity !== 'ALL') query = query.eq('entity_type', entity);
  // Keep PostgREST filter syntax separate from user-entered search text.
  const term = search.replace(/[^\p{L}\p{N} @:_-]/gu, ' ').trim();
  if (term) {
    const pattern = term.replace(/_/g, '\\_');
    const filters = [`action.ilike.%${pattern}%`, `actor_name.ilike.%${pattern}%`, `entity_type.ilike.%${pattern}%`];
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(term)) filters.push(`entity_id.eq.${term}`);
    query = query.or(filters.join(','));
  }
  const { data, error, count } = await query.order('created_at', { ascending: false }).order('id', { ascending: false }).range(page * pageSize, page * pageSize + pageSize - 1);
  if (error) throw error;
  return { total: count || 0, logs: (data || []).map((row: any) => ({
    id: row.id, actorId: row.actor_id || undefined, actorName: row.actor_name || (row.actor_id ? 'Unknown user' : 'System'),
    action: row.action, entityType: row.entity_type, entityId: row.entity_id || '',
    oldValues: row.old_values || undefined, newValues: row.new_values || undefined,
    ipAddress: row.ip_address || undefined, createdAt: row.created_at,
  })) };
}
