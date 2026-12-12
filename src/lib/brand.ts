/** Branding — single source of truth for the product name. */
export const BRAND = {
  name: 'GrainVision',
  tagline: 'Rice Analytics',
  /** "In collaboration with" strip on the landing/about pages (hidden when empty). From the concept proposal. */
  partners: ['DA-PhilRice', 'CIT-U'] as string[],
  githubUrl: 'https://github.com/PhilRice-Group-N/web-dashboard',
  email: 'grainvision21@gmail.com',
  phone: '+63 123 456 789',
}

/** Terrace photo behind the landing hero and the auth pages; it sits under a 75-80% tint, so it is compressed hard. */
export const TERRACE_PHOTO = {
  src: '/landing/terraces-1920.webp',
  srcSet: '/landing/terraces-1080.webp 1080w, /landing/terraces-1920.webp 1920w',
  sizes: '100vw',
}
