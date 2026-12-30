// The only file to touch by hand when a room does not match its photos yet. Everything is optional: what is left out is worked
// out from the light bake. Compare with `npm run shot -- --photos all` and change one thing at a time.
export const LOOK = {
  // Per room id. e: brightness (1.2 = a fifth brighter than worked out). wb: tint [r, g, b]. contrast: 0 flat to 1 strong. mid: which brightness stays the same.
  zones: {
    // living: { e: 1.1, contrast: 0.95 }, bed1: { e: 0.9, wb: [0.97, 1, 1.05] },
  },
  // True colours measured in the photos, multiplied onto a material in one room.
  tint: {
    // living: { wall: [0.95, 0.95, 0.9] },
  },
  sun: 1, // strength of the sunbeams
  see: {}, // how far the eye adapts to a brighter place it looks into: { 'living>garden': 0.5 }. Raise it if that view is too dark.
  film: {}, // changes to FILM in src/film.js
  air: {}, // changes to AIR in src/air.js
};
