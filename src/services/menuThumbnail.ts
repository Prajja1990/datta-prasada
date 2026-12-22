import thumbnails from './menuThumbs.json';

export function menuThumbnail(path?: string) {
  if (!path) return '/logo.webp';
  return Object.hasOwn(thumbnails, path) ? thumbnails[path as keyof typeof thumbnails] : path;
}
