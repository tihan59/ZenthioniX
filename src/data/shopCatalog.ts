import type { ShopProduct } from '../types';

export const SHOP_HERO_BANNER_URL =
  '/assets/images/shop_hero_collection_1796922324989.jpg';

export const STARTER_SHOP_PRODUCTS: ShopProduct[] = [
  {
    id: 'zenthionix-obsidian-hoodie',
    title: 'ZenthioniX Heavyweight Obsidian Hoodie',
    sectorId: 'cloths',
    sectorName: 'Cloths',
    priceText: '৳1,650',
    specs: '360 GSM Combed Cotton · Sizes M, L, XL',
    description:
      'Structured heavyweight fleece hoodie in deep matte obsidian charcoal with reinforced rib cuffs and clean minimal silhouette built for everyday developer and security studio comfort.',
    imageUrl: '/assets/images/shop_cloths_hoodie_1796922325292.jpg',
    inStock: true,
    featured: true,
    published: true,
    accentColor: 'cyan',
    sortOrder: 0,
  },
  {
    id: 'zenthionix-titan-security-key',
    title: 'Titan USB-C Hardware Security Key & Vault Drive',
    sectorId: 'gadgets',
    sectorName: 'Gadgets',
    priceText: '৳3,450 / $29',
    specs: 'USB-C · FIDO2 Passkey + Encrypted Storage',
    description:
      'Compact anodized aluminum and matte composite hardware security token paired with a high-speed USB-C pocket drive for hardware-backed 2FA sign-in and offline key backups.',
    imageUrl: '/assets/images/shop_gadget_hub_1796922325026.jpg',
    inStock: true,
    featured: true,
    published: true,
    accentColor: 'violet',
    sortOrder: 1,
  },
  {
    id: 'zenthionix-rfid-tech-sling',
    title: 'Ballistic RFID Tech Pouch & Cable Organizer',
    sectorId: 'accessories',
    sectorName: 'Accessories',
    priceText: '৳1,150',
    specs: 'Water-Resistant Nylon · RFID Shielded Pocket',
    description:
      'Slim everyday carry tech organizer crafted from matte ballistic nylon with an internal RFID-blocking card pocket and dedicated elastic loops for USB-C cables, power banks, and keys.',
    imageUrl: '/assets/images/shop_accessory_organizer_1796922325411.jpg',
    inStock: true,
    featured: false,
    published: true,
    accentColor: 'orange',
    sortOrder: 2,
  },
];
