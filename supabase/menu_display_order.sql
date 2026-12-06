BEGIN;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS display_order integer NOT NULL DEFAULT 0 CHECK (display_order >= 0);
CREATE INDEX IF NOT EXISTS idx_menu_items_display_order ON public.menu_items(display_order,name,id);
COMMIT;
