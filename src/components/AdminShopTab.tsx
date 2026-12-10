import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Package,
  Pencil,
  Plus,
  Save,
  ShoppingBag,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  createAdminShopProduct,
  deleteAdminShopProduct,
  updateAdminShopConfig,
  updateAdminShopProduct,
} from '../lib/api';
import {
  getFirebaseIdToken,
  removeShopProductFromFirestore,
  saveShopConfigToFirestore,
  syncShopProductToFirestore,
} from '../lib/firebase';
import type { AccentColor, ShopConfig, ShopProduct, ShopSector } from '../types';
import {
  MAX_SHOP_PRODUCTS,
  MAX_SHOP_SECTORS,
  SHOP_LOCK_SUBTITLE_MAX,
  SHOP_LOCK_TITLE_MAX,
  SHOP_PRODUCT_DESC_MAX,
  SHOP_PRODUCT_PRICE_MAX,
  SHOP_PRODUCT_SPECS_MAX,
  SHOP_PRODUCT_TITLE_MAX,
  SHOP_SECTOR_NAME_MAX,
  buildUniqueShopProductId,
  buildUniqueShopSectorId,
  sanitizeShopProduct,
  validateShopProductInput,
} from '../utils/shopHelpers';

interface AdminShopTabProps {
  authToken: string;
  cloudConnected?: boolean;
  shopConfig: ShopConfig;
  shopProducts: ShopProduct[];
  onShopConfigChanged: (next: ShopConfig) => void;
  onShopProductsChanged: (next: ShopProduct[]) => void;
  onOpenShopPage: () => void;
  onNotify: (msg: string) => void;
}

const IMAGE_PRESETS: Array<{ label: string; url: string }> = [
  {
    label: 'Cloths Hoodie',
    url: '/assets/images/shop_cloths_hoodie_1796922325292.jpg',
  },
  {
    label: 'Gadget Security Key',
    url: '/assets/images/shop_gadget_hub_1796922325026.jpg',
  },
  {
    label: 'Accessory Tech Pouch',
    url: '/assets/images/shop_accessory_organizer_1796922325411.jpg',
  },
];

const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; dotClass: string }> = [
  { id: 'cyan', label: 'Cyan', dotClass: 'bg-cyan-500' },
  { id: 'violet', label: 'Violet', dotClass: 'bg-violet-500' },
  { id: 'orange', label: 'Orange', dotClass: 'bg-orange-500' },
];

export function AdminShopTab({
  authToken,
  cloudConnected = false,
  shopConfig,
  shopProducts,
  onShopConfigChanged,
  onShopProductsChanged,
  onOpenShopPage,
  onNotify,
}: AdminShopTabProps) {
  // Lock screen text draft state
  const [lockTitle, setLockTitle] = useState(shopConfig.lockTitle);
  const [lockSubtitle, setLockSubtitle] = useState(shopConfig.lockSubtitle);
  const [savingConfig, setSavingConfig] = useState(false);

  // Sector manager state
  const [newSectorName, setNewSectorName] = useState('');
  const [editingSectorId, setEditingSectorId] = useState<string | null>(null);
  const [editingSectorName, setEditingSectorName] = useState('');

  // Product list filter + CRUD state
  const [sectorFilter, setSectorFilter] = useState<string>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [sectorId, setSectorId] = useState<string>(shopConfig.sectors[0]?.id ?? 'cloths');
  const [priceText, setPriceText] = useState('');
  const [specs, setSpecs] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [inStock, setInStock] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [published, setPublished] = useState(true);
  const [accentColor, setAccentColor] = useState<AccentColor>('cyan');
  const [formError, setFormError] = useState<string | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [togglingProductId, setTogglingProductId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ShopProduct | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);

  const persistShopConfig = async (
    nextConfig: ShopConfig,
    successToast: string,
  ): Promise<void> => {
    setSavingConfig(true);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      let saved: ShopConfig = { ...nextConfig, initialized: true };
      try {
        saved = await updateAdminShopConfig(saved, activeToken);
      } catch (srvErr) {
        if (!cloudConnected) throw srvErr;
      }

      if (cloudConnected) {
        await saveShopConfigToFirestore(saved, shopProducts);
      }

      // Sync sector labels across local products if sector names changed
      const sectorNameById = new Map(saved.sectors.map((s) => [s.id, s.name]));
      const syncedProducts = shopProducts.map((p) => {
        const latestName = sectorNameById.get(p.sectorId);
        return latestName && latestName !== p.sectorName ? { ...p, sectorName: latestName } : p;
      });
      onShopProductsChanged(syncedProducts);
      onShopConfigChanged(saved);
      setLockTitle(saved.lockTitle);
      setLockSubtitle(saved.lockSubtitle);
      onNotify(successToast);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save Shop settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleShopLock = () => {
    const nextLocked = !shopConfig.isLocked;
    void persistShopConfig(
      {
        ...shopConfig,
        isLocked: nextLocked,
        lockTitle: lockTitle.trim() || shopConfig.lockTitle,
        lockSubtitle: lockSubtitle.trim() || shopConfig.lockSubtitle,
      },
      nextLocked
        ? 'Shop is now locked (Coming Soon screen visible to visitors).'
        : 'Shop unlocked! Public catalog is now live.',
    );
  };

  const handleSaveLockCopy = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = lockTitle.trim().slice(0, SHOP_LOCK_TITLE_MAX);
    const cleanSubtitle = lockSubtitle.trim().slice(0, SHOP_LOCK_SUBTITLE_MAX);
    if (cleanTitle.length < 2 || cleanSubtitle.length < 2) {
      onNotify('Please enter both a Coming Soon headline and message.');
      return;
    }
    void persistShopConfig(
      {
        ...shopConfig,
        lockTitle: cleanTitle,
        lockSubtitle: cleanSubtitle,
      },
      'Coming Soon lock screen message saved.',
    );
  };

  const handleAddSector = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newSectorName.trim().slice(0, SHOP_SECTOR_NAME_MAX);
    if (cleanName.length < 2) {
      onNotify('Sector name must be at least 2 characters.');
      return;
    }
    if (shopConfig.sectors.length >= MAX_SHOP_SECTORS) {
      onNotify(`Maximum ${MAX_SHOP_SECTORS} sectors allowed.`);
      return;
    }
    const id = buildUniqueShopSectorId(
      cleanName,
      shopConfig.sectors.map((s) => s.id),
    );
    const nextSectors: ShopSector[] = [
      ...shopConfig.sectors,
      { id, name: cleanName, slug: id, sortOrder: shopConfig.sectors.length },
    ];
    setNewSectorName('');
    void persistShopConfig(
      { ...shopConfig, sectors: nextSectors },
      `Added sector "${cleanName}".`,
    );
  };

  const handleRenameSector = (targetId: string) => {
    const cleanName = editingSectorName.trim().slice(0, SHOP_SECTOR_NAME_MAX);
    if (cleanName.length < 2) {
      onNotify('Sector name must be at least 2 characters.');
      return;
    }
    const nextSectors = shopConfig.sectors.map((s) =>
      s.id === targetId ? { ...s, name: cleanName } : s,
    );
    setEditingSectorId(null);
    setEditingSectorName('');
    void persistShopConfig(
      { ...shopConfig, sectors: nextSectors },
      `Renamed sector to "${cleanName}".`,
    );
  };

  const handleMoveSector = (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= shopConfig.sectors.length) return;
    const copy = [...shopConfig.sectors];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    const reordered = copy.map((s, idx) => ({ ...s, sortOrder: idx }));
    void persistShopConfig({ ...shopConfig, sectors: reordered }, 'Updated sector order.');
  };

  const handleRemoveSector = (sector: ShopSector) => {
    const attachedCount = shopProducts.filter((p) => p.sectorId === sector.id).length;
    if (attachedCount > 0) {
      onNotify(
        `Move or remove the ${attachedCount} item(s) in "${sector.name}" before removing this sector.`,
      );
      return;
    }
    if (shopConfig.sectors.length <= 1) {
      onNotify('At least 1 Shop sector must remain.');
      return;
    }
    const remaining = shopConfig.sectors
      .filter((s) => s.id !== sector.id)
      .map((s, idx) => ({ ...s, sortOrder: idx }));
    if (sectorFilter === sector.id) setSectorFilter('all');
    void persistShopConfig(
      { ...shopConfig, sectors: remaining },
      `Removed sector "${sector.name}".`,
    );
  };

  const openCreateProduct = () => {
    setEditingProductId(null);
    setTitle('');
    setSectorId(
      sectorFilter !== 'all' && shopConfig.sectors.some((s) => s.id === sectorFilter)
        ? sectorFilter
        : (shopConfig.sectors[0]?.id ?? 'cloths'),
    );
    setPriceText('');
    setSpecs('');
    setDescription('');
    setImageUrl('');
    setInStock(true);
    setFeatured(false);
    setPublished(true);
    setAccentColor('cyan');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditProduct = (product: ShopProduct) => {
    setEditingProductId(product.id);
    setTitle(product.title);
    setSectorId(product.sectorId);
    setPriceText(product.priceText);
    setSpecs(product.specs);
    setDescription(product.description);
    setImageUrl(product.imageUrl);
    setInStock(product.inStock);
    setFeatured(product.featured);
    setPublished(product.published);
    setAccentColor(product.accentColor);
    setFormError(null);
    setFormOpen(true);
  };

  const closeProductForm = () => {
    if (savingProduct) return;
    setFormOpen(false);
    setEditingProductId(null);
    setFormError(null);
  };

  const handleSubmitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validated = validateShopProductInput(
      {
        title,
        sectorId,
        priceText,
        specs,
        description,
        imageUrl,
        inStock,
        featured,
        published,
        accentColor,
      },
      shopConfig.sectors,
    );
    if (!validated.ok) {
      setFormError(validated.error);
      return;
    }

    setSavingProduct(true);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      let savedProduct: ShopProduct;
      let nextProducts: ShopProduct[];
      let sortOrder = shopProducts.length;

      if (editingProductId) {
        const currentIdx = shopProducts.findIndex((p) => p.id === editingProductId);
        sortOrder =
          currentIdx >= 0 ? (shopProducts[currentIdx].sortOrder ?? currentIdx) : shopProducts.length;
        try {
          const res = await updateAdminShopProduct(editingProductId, validated.value, activeToken);
          savedProduct = res.product;
          nextProducts = res.products;
        } catch (srvErr) {
          if (!cloudConnected) throw srvErr;
          savedProduct = sanitizeShopProduct({
            id: editingProductId,
            ...validated.value,
            sortOrder,
          });
          nextProducts = shopProducts.map((p) => (p.id === editingProductId ? savedProduct : p));
        }

        if (cloudConnected) {
          await syncShopProductToFirestore(savedProduct, sortOrder, true, shopConfig, shopProducts);
        }
        onShopProductsChanged(nextProducts);
        onNotify(`Updated "${savedProduct.title}".`);
      } else {
        if (shopProducts.length >= MAX_SHOP_PRODUCTS) {
          throw new Error(`Maximum ${MAX_SHOP_PRODUCTS} shop products allowed.`);
        }
        try {
          const res = await createAdminShopProduct(validated.value, activeToken);
          savedProduct = res.product;
          nextProducts = res.products;
        } catch (srvErr) {
          if (!cloudConnected) throw srvErr;
          const id = buildUniqueShopProductId(
            validated.value.title,
            shopProducts.map((p) => p.id),
          );
          savedProduct = sanitizeShopProduct({
            id,
            ...validated.value,
            sortOrder: shopProducts.length,
          });
          nextProducts = [...shopProducts, savedProduct];
        }

        if (cloudConnected) {
          await syncShopProductToFirestore(
            savedProduct,
            savedProduct.sortOrder ?? shopProducts.length,
            false,
            shopConfig,
            shopProducts,
          );
        }
        onShopProductsChanged(nextProducts);
        onNotify(`Added "${savedProduct.title}" to Shop.`);
      }

      setFormOpen(false);
      setEditingProductId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleTogglePublish = async (product: ShopProduct) => {
    setTogglingProductId(product.id);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      const nextPayload = {
        title: product.title,
        sectorId: product.sectorId,
        sectorName: product.sectorName,
        priceText: product.priceText,
        specs: product.specs,
        description: product.description,
        imageUrl: product.imageUrl,
        inStock: product.inStock,
        featured: product.featured,
        published: !product.published,
        accentColor: product.accentColor,
      };
      let updated: ShopProduct;
      let nextProducts: ShopProduct[];
      try {
        const res = await updateAdminShopProduct(product.id, nextPayload, activeToken);
        updated = res.product;
        nextProducts = res.products;
      } catch (srvErr) {
        if (!cloudConnected) throw srvErr;
        updated = { ...product, published: !product.published };
        nextProducts = shopProducts.map((p) => (p.id === product.id ? updated : p));
      }

      if (cloudConnected) {
        await syncShopProductToFirestore(
          updated,
          product.sortOrder ?? 0,
          true,
          shopConfig,
          shopProducts,
        );
      }
      onShopProductsChanged(nextProducts);
      onNotify(
        updated.published ? `Published "${updated.title}".` : `Moved "${updated.title}" to Draft.`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to toggle product visibility.');
    } finally {
      setTogglingProductId(null);
    }
  };

  const handleDeleteProduct = async () => {
    if (!confirmDelete) return;
    setDeletingProduct(true);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      let nextProducts: ShopProduct[];
      try {
        nextProducts = await deleteAdminShopProduct(confirmDelete.id, activeToken);
      } catch (srvErr) {
        if (!cloudConnected) throw srvErr;
        nextProducts = shopProducts.filter((p) => p.id !== confirmDelete.id);
      }

      if (cloudConnected) {
        await removeShopProductFromFirestore(confirmDelete.id, shopConfig, nextProducts);
      }

      onShopProductsChanged(nextProducts);
      onNotify(`Deleted "${confirmDelete.title}" from Shop.`);
      setConfirmDelete(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete product.');
    } finally {
      setDeletingProduct(false);
    }
  };

  const visibleProducts =
    sectorFilter === 'all'
      ? shopProducts
      : shopProducts.filter((p) => p.sectorId === sectorFilter);

  return (
    <div className="space-y-8">
      {/* 1. Shop Full-Screen Lock / Unlock Control */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-400/12">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold">
              {shopConfig.isLocked ? (
                <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Locked · Public visitors see full-screen Coming Soon</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                  <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Unlocked · Public Shop storefront is live</span>
                </span>
              )}
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              Shop Access &amp; Coming Soon Lock
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenShopPage}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-200 dark:hover:bg-[#171e38]"
            >
              <span>View /shop Page</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="admin-shop-lock-toggle"
              disabled={savingConfig}
              onClick={handleToggleShopLock}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                shopConfig.isLocked
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-400 dark:text-[#070913] dark:hover:bg-emerald-300'
                  : 'bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-400 dark:text-[#070913] dark:hover:bg-amber-300'
              }`}
            >
              {savingConfig ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : shopConfig.isLocked ? (
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{shopConfig.isLocked ? 'Unlock Shop (Go Live)' : 'Lock Shop (Coming Soon)'}</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveLockCopy} className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <label
              htmlFor="shop-lock-title"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Coming Soon Headline
            </label>
            <input
              id="shop-lock-title"
              type="text"
              maxLength={SHOP_LOCK_TITLE_MAX}
              value={lockTitle}
              onChange={(e) => setLockTitle(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
            />
          </div>
          <div className="lg:col-span-5">
            <label
              htmlFor="shop-lock-subtitle"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Coming Soon Message
            </label>
            <input
              id="shop-lock-subtitle"
              type="text"
              maxLength={SHOP_LOCK_SUBTITLE_MAX}
              value={lockSubtitle}
              onChange={(e) => setLockSubtitle(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
            />
          </div>
          <div className="flex items-end lg:col-span-2">
            <button
              type="submit"
              disabled={savingConfig}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-600/35 bg-cyan-50 px-3 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 cursor-pointer disabled:opacity-60 dark:border-cyan-400/35 dark:bg-cyan-400/12 dark:text-cyan-200 dark:hover:bg-cyan-400/20"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Copy</span>
            </button>
          </div>
        </form>
      </section>

      {/* 2. Editable Shop Sectors (Cloths, Gadgets, Accessories + Custom) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              Shop Sectors ({shopConfig.sectors.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Add, rename, reorder, or remove categories such as Cloths, Gadgets, and Accessories.
            </p>
          </div>

          <form onSubmit={handleAddSector} className="flex items-center gap-2">
            <input
              type="text"
              value={newSectorName}
              onChange={(e) => setNewSectorName(e.target.value)}
              maxLength={SHOP_SECTOR_NAME_MAX}
              placeholder="New sector (e.g., Watches)"
              aria-label="New shop sector name"
              className="min-h-[38px] w-48 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={savingConfig || shopConfig.sectors.length >= MAX_SHOP_SECTORS}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700 whitespace-nowrap cursor-pointer disabled:opacity-60 dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Sector</span>
            </button>
          </form>
        </div>

        <div className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-400/12 dark:border-slate-400/14">
          {shopConfig.sectors.map((sector, idx) => {
            const count = shopProducts.filter((p) => p.sectorId === sector.id).length;
            const isEditing = editingSectorId === sector.id;
            return (
              <div
                key={sector.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-slate-400 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingSectorName}
                        onChange={(e) => setEditingSectorName(e.target.value)}
                        maxLength={SHOP_SECTOR_NAME_MAX}
                        className="min-h-[32px] rounded-md border border-cyan-500 bg-white px-2.5 py-1 text-xs text-slate-900 dark:bg-[#11162a] dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => handleRenameSector(sector.id)}
                        className="rounded-md bg-cyan-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer dark:bg-cyan-400 dark:text-[#070913]"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSectorId(null)}
                        className="rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 cursor-pointer dark:border-slate-400/20 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {sector.name}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {count} {count === 1 ? 'item' : 'items'}
                      </span>
                    </>
                  )}
                </div>

                {!isEditing && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0 || savingConfig}
                      onClick={() => handleMoveSector(idx, -1)}
                      aria-label={`Move ${sector.name} up`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer dark:border-slate-400/18 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === shopConfig.sectors.length - 1 || savingConfig}
                      onClick={() => handleMoveSector(idx, 1)}
                      aria-label={`Move ${sector.name} down`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer dark:border-slate-400/18 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSectorId(sector.id);
                        setEditingSectorName(sector.name);
                      }}
                      aria-label={`Rename ${sector.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer dark:border-slate-400/18 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={savingConfig}
                      onClick={() => handleRemoveSector(sector)}
                      aria-label={`Delete ${sector.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-orange-600 hover:bg-orange-50 cursor-pointer disabled:opacity-40 dark:border-slate-400/18 dark:text-orange-300 dark:hover:bg-orange-500/12"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Shop Products Catalog Management */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              Shop Products ({shopProducts.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Add, edit, toggle stock, or remove Cloths, Gadgets, and Accessories products.
            </p>
          </div>

          <button
            type="button"
            data-testid="admin-add-shop-product-btn"
            onClick={openCreateProduct}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-700 whitespace-nowrap cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Shop Product</span>
          </button>
        </div>

        {/* Filter bar by sector */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSectorFilter('all')}
            className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium cursor-pointer ${
              sectorFilter === 'all'
                ? 'bg-slate-900 text-white dark:bg-cyan-400 dark:text-[#070913]'
                : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-300'
            }`}
          >
            All ({shopProducts.length})
          </button>
          {shopConfig.sectors.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSectorFilter(s.id)}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium cursor-pointer ${
                sectorFilter === s.id
                  ? 'bg-slate-900 text-white dark:bg-cyan-400 dark:text-[#070913]'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-300'
              }`}
            >
              {s.name} ({shopProducts.filter((p) => p.sectorId === s.id).length})
            </button>
          ))}
        </div>

        {/* Add / Edit Product Form */}
        {formOpen && (
          <form
            onSubmit={handleSubmitProduct}
            className="mt-5 rounded-xl border border-cyan-500/35 bg-slate-50/70 p-5 dark:border-cyan-400/25 dark:bg-[#090d1b]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-400/12">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-50">
                {editingProductId ? 'Edit Shop Product' : 'Add New Shop Product'}
              </h3>
              <button
                type="button"
                onClick={closeProductForm}
                aria-label="Close product form"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Product Title
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={SHOP_PRODUCT_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., ZenthioniX Heavyweight Hoodie"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Sector
                </label>
                <select
                  value={sectorId}
                  onChange={(e) => setSectorId(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                >
                  {shopConfig.sectors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Custom Price Text
                </label>
                <input
                  type="text"
                  required
                  maxLength={SHOP_PRODUCT_PRICE_MAX}
                  value={priceText}
                  onChange={(e) => setPriceText(e.target.value)}
                  placeholder="e.g., ৳1,650 or $29"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Specs / Size / Warranty Note (optional)
                </label>
                <input
                  type="text"
                  maxLength={SHOP_PRODUCT_SPECS_MAX}
                  value={specs}
                  onChange={(e) => setSpecs(e.target.value)}
                  placeholder="e.g., Sizes M, L, XL · 100% Cotton"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Product Image URL (HTTPS or Studio Preset)
                </label>
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://... or select a studio image below"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setImageUrl(preset.url)}
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600 hover:border-cyan-500/45 hover:text-cyan-700 cursor-pointer dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-300"
                    >
                      Use {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Description
              </label>
              <textarea
                rows={3}
                required
                minLength={6}
                maxLength={SHOP_PRODUCT_DESC_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe material quality, hardware features, or packaging…"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-5 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-600 dark:text-slate-400">Accent:</span>
                {ACCENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAccentColor(opt.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 cursor-pointer ${
                      accentColor === opt.id
                        ? 'border-cyan-500 bg-white text-slate-900 dark:bg-[#1a2240] dark:text-white'
                        : 'border-slate-200 text-slate-600 dark:border-slate-400/18 dark:text-slate-400'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${opt.dotClass}`} />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={inStock}
                  onChange={(e) => setInStock(e.target.checked)}
                />
                <span>In Stock</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                />
                <span>Featured</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                />
                <span>Published</span>
              </label>
            </div>

            {formError && (
              <p
                role="alert"
                className="mt-4 rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/12 dark:text-orange-200"
              >
                {formError}
              </p>
            )}

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={closeProductForm}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700 cursor-pointer disabled:opacity-60 dark:bg-cyan-400 dark:text-[#070913]"
              >
                {savingProduct ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{editingProductId ? 'Update Product' : 'Save Product'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Product Rows */}
        {visibleProducts.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-slate-200 py-12 text-center text-xs text-slate-500 dark:border-slate-400/18 dark:text-slate-400">
            <ShoppingBag className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
            <p className="mt-2">No products in this sector yet. Click Add Shop Product above.</p>
          </div>
        ) : (
          <div className="mt-5 divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-400/12 dark:border-slate-400/14">
            {visibleProducts.map((product) => (
              <div
                key={product.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-400/16 dark:bg-[#11162a]">
                    {product.imageUrl ? (
                      <img
                        src={product.imageUrl}
                        alt={product.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Package className="h-5 w-5 text-slate-400" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-cyan-700 dark:text-cyan-300">
                        {product.sectorName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{product.inStock ? 'In Stock' : 'Out of Stock'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{product.published ? 'Published' : 'Draft'}</span>
                    </div>
                    <p className="mt-0.5 truncate font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {product.title}
                    </p>
                    <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                      {product.priceText}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={togglingProductId === product.id}
                    onClick={() => void handleTogglePublish(product)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-200"
                  >
                    {product.published ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Unpublish</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Publish</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditProduct(product)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-200"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(product)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-orange-300/70 bg-orange-50 px-3 py-1.5 text-xs font-medium text-orange-700 hover:bg-orange-100 cursor-pointer dark:border-orange-400/30 dark:bg-orange-500/10 dark:text-orange-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-400/20 dark:bg-[#0d1225]">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
              Delete Shop Product?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Are you sure you want to remove <strong>{confirmDelete.title}</strong> from{' '}
              {confirmDelete.sectorName}? This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingProduct}
                onClick={() => setConfirmDelete(null)}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingProduct}
                onClick={() => void handleDeleteProduct()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 cursor-pointer disabled:opacity-60"
              >
                {deletingProduct && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Delete Product</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
