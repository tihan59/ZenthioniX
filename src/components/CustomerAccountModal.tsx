import React, { useEffect, useState } from 'react';
import {
  BookmarkCheck,
  ExternalLink,
  Heart,
  Loader2,
  LogIn,
  LogOut,
  Package,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  AppRelease,
  CustomerUser,
  ServiceInquiry,
  ShopProduct,
  SiteLanguage,
  WishlistStorage,
} from '../types';
import { ApiHttpError, cancelShopOrder, submitOrderReturnRequest } from '../lib/api';
import {
  cancelMyOrderInFirestore,
  fetchMyOrdersFromFirestore,
  formatFirebaseAuthError,
  signInCustomerWithGoogle,
  signOutFirebase,
  submitInquiryToFirestore,
} from '../lib/firebase';
import { getUiText } from '../utils/i18n';
import {
  canCustomerCancelOrder,
  canCustomerRequestReturn,
  getOrderStageInfo,
} from '../utils/shopHelpers';

interface CustomerAccountModalProps {
  isOpen: boolean;
  customerUser: CustomerUser | null;
  language: SiteLanguage;
  wishlist: WishlistStorage;
  apps: readonly AppRelease[];
  shopProducts: readonly ShopProduct[];
  onClose: () => void;
  onRemoveSavedApp: (appId: string) => void;
  onRemoveSavedProduct: (productId: string) => void;
  onSelectApp: (app: AppRelease) => void;
  onOpenShop: () => void;
  onTrackRef?: (refCode: string) => void;
}

export const CustomerAccountModal: React.FC<CustomerAccountModalProps> = ({
  isOpen,
  customerUser,
  language,
  wishlist,
  apps,
  shopProducts,
  onClose,
  onRemoveSavedApp,
  onRemoveSavedProduct,
  onSelectApp,
  onOpenShop,
  onTrackRef,
}) => {
  const ui = getUiText(language);
  const [activeTab, setActiveTab] = useState<'orders' | 'wishlist'>('orders');
  const [orders, setOrders] = useState<ServiceInquiry[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelReasonDraft, setCancelReasonDraft] = useState('');
  const [cancelSubmittingId, setCancelSubmittingId] = useState<string | null>(null);
  const [returnOrderId, setReturnOrderId] = useState<string | null>(null);
  const [returnType, setReturnType] = useState<'return' | 'warranty' | 'exchange'>('return');
  const [returnReasonDraft, setReturnReasonDraft] = useState('');
  const [returnSubmittingId, setReturnSubmittingId] = useState<string | null>(null);
  const [returnSuccessByOrder, setReturnSuccessByOrder] = useState<Record<string, string>>({});

  const loadMyOrders = async (uid: string) => {
    setLoadingOrders(true);
    setErrorMsg(null);
    try {
      const list = await fetchMyOrdersFromFirestore(uid);
      setOrders(list);
    } catch {
      setErrorMsg('Could not load synced orders right now. Please try refreshing.');
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (customerUser?.uid) {
      void loadMyOrders(customerUser.uid);
    } else {
      setOrders([]);
    }
  }, [isOpen, customerUser?.uid]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const savedApps = apps.filter((a) => wishlist.appIds.includes(a.id));
  const savedProducts = shopProducts.filter((p) => wishlist.productIds.includes(p.id));

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setErrorMsg(null);
    try {
      await signInCustomerWithGoogle();
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setErrorMsg(null);
    try {
      await signOutFirebase();
      setOrders([]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-out failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCancelOrder = async (ord: ServiceInquiry) => {
    setCancelSubmittingId(ord.id);
    setErrorMsg(null);
    const cleanReason = cancelReasonDraft.trim();
    const note = cleanReason ? `Cancelled by customer: ${cleanReason}` : 'Cancelled by customer';
    try {
      let serverCancelled = false;
      let serverCloudSynced = false;
      try {
        const res = await cancelShopOrder(ord.referenceCode, cleanReason);
        serverCancelled = true;
        serverCloudSynced = Boolean(res.cloudSynced);
      } catch (srvErr) {
        if (
          srvErr instanceof ApiHttpError &&
          srvErr.status >= 400 &&
          srvErr.status < 500 &&
          srvErr.status !== 404
        ) {
          throw srvErr;
        }
      }

      if (!serverCancelled) {
        await cancelMyOrderInFirestore(ord.id, ord.referenceCode, cleanReason);
      } else if (!serverCloudSynced) {
        await cancelMyOrderInFirestore(ord.id, ord.referenceCode, cleanReason).catch(
          () => undefined,
        );
      }

      setOrders((prev) =>
        prev.map((item) =>
          item.id === ord.id ? { ...item, status: 'closed', trackingNote: note } : item,
        ),
      );
      setCancellingOrderId(null);
      setCancelReasonDraft('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not cancel this order.');
    } finally {
      setCancelSubmittingId(null);
    }
  };

  const handleReturnOrderSubmit = async (ord: ServiceInquiry) => {
    if (returnReasonDraft.trim().length < 10) {
      setErrorMsg('Please describe the return or warranty issue (at least 10 characters).');
      return;
    }
    setReturnSubmittingId(ord.id);
    setErrorMsg(null);
    try {
      const res = await submitOrderReturnRequest(ord.referenceCode, {
        requestType: returnType,
        reason: returnReasonDraft.trim(),
        ...(customerUser?.uid ? { customerUid: customerUser.uid } : {}),
      });
      if (res.inquiry) {
        if (!res.cloudSynced) {
          await submitInquiryToFirestore({
            ...res.inquiry,
            kind: res.inquiry.kind ?? 'return_request',
          }).catch(() => undefined);
        }
        setOrders((prev) => [res.inquiry!, ...prev]);
      }
      setReturnSuccessByOrder((prev) => ({ ...prev, [ord.id]: res.referenceCode }));
      setReturnOrderId(null);
      setReturnReasonDraft('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not submit return request.');
    } finally {
      setReturnSubmittingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-account-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#232c4d] bg-white dark:bg-[#0d1224] text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-[#1e2644] bg-slate-50/80 dark:bg-[#11172f]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-600/10 dark:bg-cyan-400/10 text-cyan-700 dark:text-cyan-300 flex items-center justify-center">
              <User className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="customer-account-title" className="font-display text-lg font-bold">
                {ui.account.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {customerUser
                  ? customerUser.email
                  : ui.account.subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-[#1b2344] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-700 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Profile Bar or Sign In Prompt */}
          {customerUser ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-[#1e2644] bg-slate-50 dark:bg-[#131932] p-4">
              <div className="flex items-center gap-3">
                {customerUser.photoURL ? (
                  <img
                    src={customerUser.photoURL}
                    alt={customerUser.displayName}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-[#2a345c]"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-cyan-600 text-white flex items-center justify-center font-bold text-sm">
                    {(customerUser.displayName || customerUser.email || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {customerUser.displayName || 'Verified Member'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {customerUser.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={authBusy}
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#283359] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a2242] transition-colors disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                {ui.account.signOut}
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-cyan-200/80 dark:border-cyan-500/25 bg-cyan-50/70 dark:bg-cyan-950/20 p-5 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {ui.account.subtitle}
              </p>
              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleSignIn}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {authBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                )}
                {ui.account.signInWithGoogle}
              </button>
            </div>
          )}

          {/* Portal Sub-tabs */}
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-[#1e2644] pb-3">
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'orders'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#161e3b]'
              }`}
            >
              <Package className="w-3.5 h-3.5" aria-hidden="true" />
              {ui.account.ordersTab} ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('wishlist')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'wishlist'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#161e3b]'
              }`}
            >
              <Heart className="w-3.5 h-3.5" aria-hidden="true" />
              {ui.account.savedTab} ({savedApps.length + savedProducts.length})
            </button>
          </div>

          {activeTab === 'orders' ? (
            <div className="space-y-3">
              {!customerUser ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                  Sign in with Google above to sync and view orders submitted under your account.
                </p>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Orders, bug reports & inquiries submitted while signed in
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadMyOrders(customerUser.uid)}
                      disabled={loadingOrders}
                      className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 dark:text-cyan-300 hover:underline disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${loadingOrders ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      Refresh
                    </button>
                  </div>

                  {loadingOrders ? (
                    <div className="py-8 flex items-center justify-center text-slate-500 text-xs gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      Loading your history...
                    </div>
                  ) : orders.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 dark:border-[#232c4d] p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      {ui.account.noOrders}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {orders.map((ord) => {
                        const stage = getOrderStageInfo(ord.status, ord.trackingNote);
                        const canCancel =
                          ord.kind === 'shop_order' &&
                          canCustomerCancelOrder(ord.status, ord.trackingNote);
                        const canReturn =
                          ord.kind === 'shop_order' &&
                          canCustomerRequestReturn(ord.status, ord.trackingNote);
                        const returnTicket = returnSuccessByOrder[ord.id];
                        return (
                          <div
                            key={ord.id}
                            className="rounded-xl border border-slate-200 dark:border-[#1e2644] bg-slate-50/70 dark:bg-[#121830] p-4 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-cyan-700 dark:text-cyan-300">
                                  {ord.referenceCode}
                                </span>
                                <span className="text-[11px] uppercase tracking-wider px-2 py-0.5 rounded bg-slate-200/70 dark:bg-[#1e284b] text-slate-700 dark:text-slate-300">
                                  {(ord.kind || 'service').replace('_', ' ')}
                                </span>
                              </div>
                              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                {ord.kind === 'shop_order' ? stage.label : ord.status.replace('_', ' ')}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {ord.serviceTitle}
                            </p>
                            {ord.trackingNote && (
                              <p className="text-xs text-slate-600 dark:text-slate-300">
                                Note: {ord.trackingNote}
                              </p>
                            )}
                            {returnTicket && (
                              <p className="rounded-lg border border-emerald-500/30 bg-emerald-50 px-3 py-1.5 text-[11px] font-medium text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                                {language === 'bn' ? 'রিটার্ন / ওয়ারেন্টি রিকোয়েস্ট জমা হয়েছে' : 'Return / Warranty request submitted'}:{' '}
                                <span className="font-mono font-bold">{returnTicket}</span>
                              </p>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                              <span>
                                {new Date(ord.createdAt).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                })}
                              </span>
                              <div className="flex flex-wrap items-center gap-3">
                                {canCancel && cancellingOrderId !== ord.id && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCancellingOrderId(ord.id);
                                      setReturnOrderId(null);
                                      setCancelReasonDraft('');
                                    }}
                                    className="font-semibold text-orange-700 dark:text-orange-300 hover:underline cursor-pointer"
                                  >
                                    {ui.shop.cancelOrderBtn}
                                  </button>
                                )}
                                {canReturn && returnOrderId !== ord.id && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReturnOrderId(ord.id);
                                      setCancellingOrderId(null);
                                      setReturnReasonDraft('');
                                    }}
                                    className="inline-flex items-center gap-1 font-semibold text-violet-700 dark:text-violet-300 hover:underline cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                    {ui.shop.returnRequestBtn}
                                  </button>
                                )}
                                {ord.kind === 'shop_order' && onTrackRef && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onTrackRef(ord.referenceCode);
                                      onClose();
                                    }}
                                    className="inline-flex items-center gap-1 font-semibold text-cyan-700 dark:text-cyan-300 hover:underline cursor-pointer"
                                  >
                                    Track Status
                                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {cancellingOrderId === ord.id && (
                              <div className="mt-2 space-y-2 rounded-lg border border-orange-300/70 bg-orange-50/80 p-3 text-xs dark:border-orange-400/30 dark:bg-orange-500/10">
                                <p className="font-semibold text-orange-900 dark:text-orange-200">
                                  {ui.shop.confirmCancelPrompt}
                                </p>
                                <input
                                  type="text"
                                  maxLength={160}
                                  value={cancelReasonDraft}
                                  onChange={(e) => setCancelReasonDraft(e.target.value)}
                                  placeholder={ui.shop.cancelReasonPlaceholder}
                                  className="min-h-[34px] w-full rounded-md border border-orange-200 bg-white px-2.5 text-xs text-slate-900 dark:border-orange-400/25 dark:bg-[#0d1225] dark:text-slate-100"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={cancelSubmittingId === ord.id}
                                    onClick={() => void handleCancelOrder(ord)}
                                    className="rounded-md bg-orange-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-orange-700 disabled:opacity-50 cursor-pointer"
                                  >
                                    {cancelSubmittingId === ord.id
                                      ? 'Cancelling…'
                                      : ui.shop.confirmCancelAction}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setCancellingOrderId(null)}
                                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-300 cursor-pointer"
                                  >
                                    {ui.shop.keepOrderAction}
                                  </button>
                                </div>
                              </div>
                            )}

                            {returnOrderId === ord.id && (
                              <div className="mt-2 space-y-2 rounded-lg border border-cyan-500/30 bg-white p-3 text-xs dark:border-cyan-400/25 dark:bg-[#0d1225]">
                                <p className="font-semibold text-slate-900 dark:text-slate-100">
                                  {ui.shop.returnRequestBtn}
                                </p>
                                <select
                                  aria-label="Request type"
                                  value={returnType}
                                  onChange={(e) =>
                                    setReturnType(
                                      e.target.value as 'return' | 'warranty' | 'exchange',
                                    )
                                  }
                                  className="min-h-[34px] w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-100"
                                >
                                  <option value="return">Return Request</option>
                                  <option value="warranty">Warranty Claim</option>
                                  <option value="exchange">Size / Variant Exchange</option>
                                </select>
                                <textarea
                                  rows={2}
                                  maxLength={1500}
                                  value={returnReasonDraft}
                                  onChange={(e) => setReturnReasonDraft(e.target.value)}
                                  placeholder={ui.shop.returnReasonPlaceholder}
                                  className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-100"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={returnSubmittingId === ord.id}
                                    onClick={() => void handleReturnOrderSubmit(ord)}
                                    className="rounded-md bg-cyan-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-cyan-700 disabled:opacity-50 cursor-pointer dark:bg-cyan-400 dark:text-[#070913]"
                                  >
                                    {returnSubmittingId === ord.id
                                      ? 'Submitting…'
                                      : ui.shop.submitReturnBtn}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setReturnOrderId(null)}
                                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-300 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {savedApps.length === 0 && savedProducts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-[#232c4d] p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Your saved apps and shop items will appear here and sync across devices when signed in.
                </div>
              ) : (
                <>
                  {savedApps.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Saved Android Apps ({savedApps.length})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {savedApps.map((app) => (
                          <div
                            key={app.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-[#1e2644] bg-slate-50/70 dark:bg-[#121830] p-3"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onSelectApp(app);
                                onClose();
                              }}
                              className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-85 transition-opacity"
                            >
                              <BookmarkCheck className="w-4 h-4 shrink-0 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold truncate">{app.name}</p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  v{app.version} · {app.category}
                                </p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveSavedApp(app.id)}
                              aria-label={`Remove ${app.name} from saved apps`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {savedProducts.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Saved Shop Items ({savedProducts.length})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {savedProducts.map((product) => (
                          <div
                            key={product.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-[#1e2644] bg-slate-50/70 dark:bg-[#121830] p-3"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onOpenShop();
                                onClose();
                              }}
                              className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-85 transition-opacity"
                            >
                              <ShoppingBag className="w-4 h-4 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold truncate">{product.title}</p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {product.priceText} · {product.sectorName}
                                </p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveSavedProduct(product.id)}
                              aria-label={`Remove ${product.title} from saved items`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
