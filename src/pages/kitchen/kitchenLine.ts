import type { OrderItem } from '../../types';

// Read the recipe saved with the order, even if the live menu has changed.
export function kitchenLine(item: Pick<OrderItem, 'name' | 'nameKn' | 'quantity'>, language: string) {
  const recipe = /^(.+?)\s+\((\d+\s*×[\s\S]+)\)$/u;
  const label = language === 'kn' && item.nameKn?.trim() || item.name.trim();
  const localized = label.match(recipe);
  const snapshot = localized || item.name.trim().match(recipe);
  const title = localized?.[1] || label;
  // Keep sides such as "+ Mint chutney" with the dish they accompany.
  const dishes = snapshot ? snapshot[2].split(/\s*\+\s*(?=\d+\s*×)/u).map(part => {
    const [, count, name] = part.match(/^(\d+)\s*×\s*([\s\S]*)$/u)!;
    return { name: name.trim(), quantity: Number(count) * item.quantity };
  }) : [];
  return { title, dishes };
}
