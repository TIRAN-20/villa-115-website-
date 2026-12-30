// Everything the website says, and how it looks. index.html and tour.html are filled from this file when the site is built (src/home/page.js).
// Only facts from the listing, the photos or the owner. Leave a part out (or empty) and it disappears from the page.
export default {
  name: 'Example villa', // as the owner calls it
  place: 'Town, Country',
  title: 'Example villa: a one-bedroom pool villa', // browser tab and search results
  description: 'A one-bedroom villa with a private pool. See the floor plan and walk through it in 3D.',

  // The look. Take the accent and the tint of the greys from this villa's own materials (its pool, door, tiles), not from another villa.
  // font: any family from @fontsource-variable (npm i it, and change the @import at the top of src/home/home.css and src/style.css).
  theme: { page: '#f4f3f1', raised: '#e8e6e2', card: '#fcfbfa', ink: '#1f1d1a', soft: '#53504a', muted: '#6b675f', accent: '#7a3f1d', accentDark: '#5f2f14', night: '#2a211b', font: '"Instrument Sans Variable",system-ui,sans-serif', corner: '6px' },

  // photo: the two-digit number of a photo, 'hero' or 'tour' (tools/photos.mjs makes them). focus: the part that must stay in the picture, also on phones.
  hero: { photo: 'hero', alt: 'The pool terrace', focus: '50% 50%', focusPhone: '50% 50%', head: 'A one-bedroom villa around its own pool', text: 'One or two short sentences: where it is and what is special about it.' },
  about: {
    head: 'One sentence that could only be about this villa',
    facts: [['Bedroom', '1'], ['Bathroom', '1'], ['Pool, for your stay only', '3.6 m']],
    photos: [{ photo: 'hero', alt: 'The living room', caption: 'The living room' }, { photo: 'hero', alt: 'The terrace', caption: 'The terrace' }],
  },
  // at: the stop in the 3D tour. room: the room whose size is shown. width: 4 to 8 of 12 columns, two in a row add up to 12.
  rooms: [
    { at: 'terrace', room: 'terrace', photo: 'hero', alt: 'The pool terrace', name: 'The pool terrace', text: 'What a guest sees and does here.', width: 7 },
    { at: 'bed1', room: 'bed1', photo: 'hero', alt: 'The bedroom', name: 'The bedroom', text: 'What a guest sees and does here.', width: 5 },
  ],
  roomsText: 'One line about what ties the rooms together.',
  tour: { photo: 'tour', alt: 'The pool terrace, as it looks in the 3D tour' }, // a picture made with npm run shot
  near: [], // [['Beach', '400 m on foot', 'One line about it']] only what the listing or a checked source says
  season: null, // { head, text, source: 'Rain in mm, long-term averages for ...', months: [[high °C, low °C, rain mm, rainy days] x 12] } from a checked source
  photo: { photo: 'hero', alt: 'A door opening into the bedroom' }, // beside the booking form
  maxGuests: 2,
  contact: { whatsapp: '', email: '', airbnb: '' }, // whatsapp: digits with country code. Empty ones are left out
};
