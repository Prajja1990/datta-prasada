export type MenuCatalog = 'ALWAYS' | 'MORNING' | 'EVENING' | 'WEEKEND' | 'FESTIVAL';
export const catalogLabels: Record<MenuCatalog, string> = { ALWAYS: 'All service hours', MORNING: 'Morning', EVENING: 'Evening', WEEKEND: 'Weekend', FESTIVAL: 'Festival' };
export interface CatalogFields {
  catalogType: MenuCatalog;
  catalogSessions: string[];
  festivalStart: string;
  festivalEnd: string;
}
export const defaultCatalog: CatalogFields = { catalogType: 'ALWAYS', catalogSessions: ['morning', 'evening'], festivalStart: '', festivalEnd: '' };
