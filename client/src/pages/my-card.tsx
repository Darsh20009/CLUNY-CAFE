import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import SarIcon from "@/components/sar-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChevronRight, ArrowLeftRight, Star, Wallet, Coffee, Gift } from "lucide-react";
import ClunyCard from "@/components/ClunyCard";
import { useCustomer } from "@/contexts/CustomerContext";
import { useLocation } from "wouter";
import { CustomerLayout } from "@/components/layouts/CustomerLayout";
import QRCodeLib from "qrcode";
import { useTranslate } from "@/lib/useTranslate";
import { useTranslation } from "react-i18next";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { brand } from "@/lib/brand";
import clunyLogo from "@assets/cluny-logo-customer.png";
import { isCapacitorNative, getServerUrl } from "@/lib/server-url";

export default function MyCardPage() {
  const { customer } = useCustomer();
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [qrCodeUrl, setQrCodeUrl] = useState<string>("");
  const [addingToWallet, setAddingToWallet] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [transferPhone, setTransferPhone] = useState("");
  const [transferPoints, setTransferPoints] = useState("");
  const [transferPin, setTransferPin] = useState("");
  const [selectedRewardProductId, setSelectedRewardProductId] = useState("");
  const [redeemedProductName, setRedeemedProductName] = useState("");
  const tc = useTranslate();
  const { i18n } = useTranslation();
  const brandGreen = brand.colors.primary.hex;
  const dir = i18n.language === "en" ? "ltr" : "rtl";

  const { data: loyaltyCards = [], isLoading: loadingCards } = useQuery<any[]>({
    queryKey: ["/api/customer/loyalty-cards"],
    enabled: !!customer,
  });

  const { data: settings } = useQuery<any>({
    queryKey: ["/api/public/loyalty-settings"],
  });

  const card = loyaltyCards[0];
  const points = card?.points ?? 0;
  const pointsValueInSar = settings?.pointsValueInSar ?? 0.02;
  const sarValueNum = parseFloat((points * pointsValueInSar).toFixed(2));
  const { data: stampRewards, isLoading: loadingStampRewards } = useQuery<any>({
    queryKey: ["/api/customer/stamp-reward-products"],
    enabled: !!customer && !!card,
    staleTime: 15000,
  });

  const redeemStampRewardMutation = useMutation({
    mutationFn: async () => {
      if (!selectedRewardProductId) throw new Error(tc("اختر المنتج المجاني أولًا", "Choose a free product first"));
      const response = await apiRequest("POST", "/api/customer/redeem-stamp-reward", {
        productId: selectedRewardProductId,
        requestId: crypto.randomUUID(),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || tc("تعذّر استرداد المكافأة", "Could not redeem reward"));
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["/api/customer/loyalty-cards"] });
      qc.invalidateQueries({ queryKey: ["/api/customer/stamp-reward-products"] });
      qc.invalidateQueries({ queryKey: ["/api/customer/loyalty-transactions"] });
      setSelectedRewardProductId("");
      setRedeemedProductName(data.productName || "");
      toast({
        title: tc("تم استرداد المكافأة", "Reward redeemed"),
        description: tc(`أظهر هذه الصفحة للكاشير لاستلام ${data.productName}`, `Show this page to the cashier to collect ${data.productName}`),
      });
    },
    onError: (error: any) => toast({
      title: tc("تعذّر استرداد المكافأة", "Could not redeem reward"),
      description: error?.message || tc("حاول مرة أخرى", "Please try again"),
      variant: "destructive",
    }),
  });

  useEffect(() => {
    const qrData = card?.qrToken || card?.cardNumber;
    if (!qrData) return;
    QRCodeLib.toDataURL(qrData, {
      width: 260,
      margin: 2,
      color: { dark: "#111111", light: "#ffffff" },
    })
      .then(setQrCodeUrl)
      .catch(console.error);
  }, [card?.qrToken, card?.cardNumber]);

  const transferMutation = useMutation({
    mutationFn: async (data: { recipientPhone: string; points: number; pin?: string }) =>
      apiRequest("POST", "/api/customer/transfer-points", data),
    onSuccess: () => {
      toast({
        title: tc("✅ تم التحويل بنجاح", "✅ Transfer successful"),
        description: tc(`تم تحويل ${transferPoints} نقطة`, `Transferred ${transferPoints} points`),
      });
      qc.invalidateQueries({ queryKey: ["/api/customer/loyalty-cards"] });
      qc.invalidateQueries({ queryKey: ["/api/customer/loyalty-transactions"] });
      setTransferPhone("");
      setTransferPoints("");
      setTransferPin("");
      setShowTransfer(false);
    },
    onError: (err: any) => {
      const msg = err?.message || tc("فشل التحويل", "Transfer failed");
      toast({ title: tc("خطأ", "Error"), description: msg, variant: "destructive" });
    },
  });

  const handleTransfer = () => {
    const pts = parseInt(transferPoints);
    if (!transferPhone || !pts || pts <= 0) {
      toast({ title: tc("خطأ", "Error"), description: tc("أدخل رقم الجوال والنقاط", "Enter phone and points"), variant: "destructive" });
      return;
    }
    if (pts > points) {
      toast({ title: tc("خطأ", "Error"), description: tc("النقاط غير كافية", "Insufficient points"), variant: "destructive" });
      return;
    }
    transferMutation.mutate({ recipientPhone: transferPhone, points: pts, pin: transferPin || undefined });
  };

  const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  const handleAddToAppleWallet = async () => {
    setAddingToWallet(true);
    try {
      // On Capacitor (native iOS app): open pass URL in SFSafariViewController.
      // Safari handles .pkpass natively and shows "Add to Apple Wallet" automatically.
      if (isCapacitorNative()) {
        const { Browser } = await import(/* @vite-ignore */ "@capacitor/browser");
        const passUrl = `${getServerUrl()}/api/wallet/apple-pass`;
        toast({
          title: tc("⏳ جارٍ الفتح...", "⏳ Opening…"),
          description: tc("سيظهر زر 'إضافة إلى Apple Wallet' بعد لحظة", "The 'Add to Apple Wallet' button will appear shortly"),
        });
        await Browser.open({ url: passUrl, presentationStyle: "popover", toolbarColor: "#0d0d0d" });
        return;
      }

      // On regular iOS Safari: direct navigation is enough — Safari handles .pkpass
      if (isIOS) {
        toast({
          title: tc("⏳ جارٍ التحضير...", "⏳ Preparing…"),
          description: tc("سيفتح Apple Wallet خلال ثوانٍ", "Opening Apple Wallet shortly…"),
        });
        await new Promise((r) => setTimeout(r, 350));
        window.location.href = "/api/wallet/apple-pass";
        return;
      }

      // On Android / desktop: download .pkpass file
      const resp = await fetch("/api/wallet/apple-pass", { method: "GET", credentials: "include" });
      const contentType = resp.headers.get("content-type") || "";
      if (!resp.ok || !contentType.includes("pkpass")) {
        let errMsg = tc("فشل إنشاء البطاقة", "Failed to generate pass");
        try { const err = await resp.json(); errMsg = err?.error || errMsg; } catch (_) {}
        toast({ title: tc("خطأ", "Error"), description: errMsg, variant: "destructive" });
        return;
      }
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(new Blob([blob], { type: "application/vnd.apple.pkpass" }));
      const a = document.createElement("a");
      a.href = blobUrl; a.download = "cluny-loyalty.pkpass"; a.style.display = "none";
      document.body.appendChild(a);
      try {
        a.click();
      } finally {
        a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 8000);
      toast({
        title: tc("✅ تم التحميل", "✅ Downloaded"),
        description: tc("افتح ملف .pkpass لإضافته لـ Apple Wallet", "Open .pkpass to add to Apple Wallet"),
      });
    } catch (e: any) {
      toast({
        title: tc("خطأ", "Error"),
        description: e?.message || tc("تعذّر الوصول للخادم", "Could not reach server"),
        variant: "destructive",
      });
    } finally {
      setAddingToWallet(false);
    }
  };

  /* ── Not logged in ── */
  if (!customer) {
    return (
      <CustomerLayout>
        <div className="flex flex-col items-center justify-center min-h-screen gap-5 p-8" style={{ background: "#0a0a0a" }} dir={dir}>
          <div style={{ width: 72, height: 72, borderRadius: "50%", background: "rgba(45,155,110,0.1)", border: "1px solid rgba(45,155,110,0.3)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Star style={{ color: brandGreen, width: 32, height: 32 }} />
          </div>
          <div className="text-center">
            <p className="text-white font-bold text-lg mb-1">{tc("بطاقة الولاء", "Loyalty Card")}</p>
            <p className="text-white/40 text-sm">{tc("سجّل دخولك للوصول إلى بطاقتك", "Log in to access your card")}</p>
          </div>
          <Button onClick={() => setLocation("/auth")} data-testid="button-login" style={{ background: brandGreen, color: "#fff", fontWeight: 700, height: 48, paddingInline: 32 }}>
            {tc("تسجيل الدخول", "Log In")}
          </Button>
        </div>
      </CustomerLayout>
    );
  }

  /* ── Loading ── */
  if (loadingCards) {
    return (
      <CustomerLayout>
        <div className="flex items-center justify-center min-h-screen" style={{ background: "#0a0a0a" }}>
          <div className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: brandGreen, borderTopColor: "transparent" }} />
        </div>
      </CustomerLayout>
    );
  }

  /* ── Main card view ── */
  return (
    <CustomerLayout>
      <div className="min-h-screen flex flex-col pb-28" style={{ background: "#0a0a0a" }} dir={dir}>

        {/* ── Top bar ── */}
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <Button variant="ghost" size="icon" onClick={() => setLocation("/")} data-testid="button-back" style={{ color: "rgba(255,255,255,0.4)" }}>
            <ChevronRight className="w-5 h-5" />
          </Button>
          <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 13, fontWeight: 600 }}>
            {tc("بطاقة الولاء", "Loyalty Card")}
          </p>
          <img src={clunyLogo} alt="CLUNY" style={{ width: 36, height: 36, borderRadius: 10, objectFit: "cover" }} />
        </div>

        {/* ── Hero: greeting + points ── */}
        <div className="px-5 pt-4 pb-6">
          {/* Customer name */}
          <p style={{ color: "rgba(45,155,110,0.8)", fontSize: 11, fontWeight: 600, margin: "0 0 4px", textTransform: "uppercase" }}>
            {tc("مرحباً،", "Welcome,")}
          </p>
          <p style={{ color: "#fff", fontSize: 26, fontWeight: 800, margin: "0 0 20px", lineHeight: 1.1 }} data-testid="text-customer-name">
            {customer?.name || tc("عزيزي العميل", "Valued Customer")}
          </p>

          {/* Points stat cards */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div style={{ background: "rgba(45,155,110,0.07)", border: "1px solid rgba(45,155,110,0.2)", borderRadius: 16, padding: "14px 16px" }}>
              <p style={{ color: "rgba(45,155,110,0.8)", fontSize: 10, margin: "0 0 6px", textTransform: "uppercase" }}>
                {tc("نقاطي", "My Points")}
              </p>
              <p style={{ color: brandGreen, fontSize: 30, fontWeight: 900, margin: 0, lineHeight: 1, textShadow: "0 0 20px rgba(45,155,110,0.4)" }} data-testid="text-hero-points">
                {points.toLocaleString()}
              </p>
            </div>
            <div style={{ background: "rgba(45,155,110,0.07)", border: "1px solid rgba(45,155,110,0.15)", borderRadius: 16, padding: "14px 16px" }}>
            <p style={{ color: "rgba(45,155,110,0.8)", fontSize: 10, margin: "0 0 6px", textTransform: "uppercase" }}>
                {tc("القيمة", "Value")}
              </p>
              <p style={{ color: "#fff", fontSize: 22, fontWeight: 800, margin: 0, lineHeight: 1 }}>
                {sarValueNum.toFixed(2)}
                <SarIcon size={12} className="opacity-45 invert" />
              </p>
            </div>
          </div>
        </div>

        {/* ── The Card ── */}
        <div className="px-4 mb-7">
          <ClunyCard
            phone={customer?.phone}
            points={points}
            sarValue={sarValueNum}
            customerName={customer?.name || card?.customerName}
          />
        </div>

        <div className="px-4 mb-7">
          <div
            className="rounded-3xl p-5 overflow-hidden"
            style={{
              background: "linear-gradient(135deg, #153d2e 0%, #10241e 55%, #171710 100%)",
              border: "1px solid rgba(194, 164, 96, 0.32)",
              boxShadow: "0 18px 44px rgba(0,0,0,0.32)",
            }}
            data-testid="stamp-loyalty-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p style={{ color: "#e5c982", fontSize: 11, fontWeight: 800, margin: "0 0 5px" }}>
                  {tc("بطاقة الأكواب", "Cup stamp card")}
                </p>
                <p style={{ color: "#fff", fontSize: 20, fontWeight: 900, margin: 0 }}>
                  {tc("٥ أكواب مدفوعة، السادس مجانًا", "Buy 5 cups, get the 6th free")}
                </p>
              </div>
              <Gift style={{ color: "#e5c982", width: 25, height: 25, flexShrink: 0 }} />
            </div>
            <div className="flex justify-between gap-2 mt-5" aria-label={tc("خمسة أختام ومكافأة", "Five stamps and a reward")}>
              {Array.from({ length: 6 }).map((_, index) => {
                const isReward = index === 5;
                const filled = !isReward && index < Math.min(5, Number(card?.stamps) || 0);
                return (
                  <div
                    key={index}
                    className="flex-1 aspect-square max-w-12 rounded-full flex items-center justify-center"
                    style={{
                      background: isReward && (stampRewards?.availableRewards || 0) > 0
                        ? "rgba(229,201,130,0.22)"
                        : filled ? "rgba(229,201,130,0.20)" : "rgba(255,255,255,0.04)",
                      border: `1.5px solid ${isReward || filled ? "#e5c982" : "rgba(255,255,255,0.2)"}`,
                      color: isReward || filled ? "#e5c982" : "rgba(255,255,255,0.38)",
                    }}
                    data-testid={`stamp-slot-${index + 1}`}
                  >
                    {isReward ? <Gift className="w-5 h-5" /> : <Coffee className="w-5 h-5" />}
                  </div>
                );
              })}
            </div>
            <p style={{ color: "rgba(255,255,255,0.72)", fontSize: 12, margin: "12px 0 0" }}>
              {tc(`${Math.min(5, Number(card?.stamps) || 0)} من ٥ أختام`, `${Math.min(5, Number(card?.stamps) || 0)} of 5 stamps`)}
              {(stampRewards?.availableRewards || 0) > 0
                ? ` • ${tc(`${stampRewards.availableRewards} مكافأة جاهزة`, `${stampRewards.availableRewards} reward(s) ready`)}`
                : ""}
            </p>
          </div>
        </div>

        {(stampRewards?.availableRewards || 0) > 0 && (
          <div className="px-4 mb-7">
            <div className="rounded-2xl p-4 space-y-3" style={{ background: "rgba(45,155,110,0.08)", border: "1px solid rgba(45,155,110,0.24)" }}>
              <div>
                <p className="font-bold text-white">{tc("اختر منتجًا اشتريته سابقًا", "Choose a product you bought before")}</p>
                <p className="text-xs mt-1 text-white/55">{tc("استرداد المكافأة يسجل المنتج المختار على بطاقتك. اعرضه للكاشير عند الاستلام.", "Redeeming records your selected product on the card. Show it to the cashier when collecting.")}</p>
              </div>
              {loadingStampRewards ? (
                <p className="text-sm text-white/55">{tc("جارٍ تحميل مشترياتك...", "Loading your purchases...")}</p>
              ) : (stampRewards?.products || []).length ? (
                <>
                  <select
                    value={selectedRewardProductId}
                    onChange={(event) => setSelectedRewardProductId(event.target.value)}
                    className="w-full h-12 rounded-xl px-3 bg-black/30 border border-white/15 text-white"
                    data-testid="select-stamp-reward-product"
                  >
                    <option value="" className="text-black">{tc("اختر المنتج المجاني", "Choose the free product")}</option>
                    {stampRewards.products.map((product: any) => (
                      <option key={product.id} value={product.id} className="text-black">
                        {product.nameAr}{product.nameEn ? ` / ${product.nameEn}` : ""}
                      </option>
                    ))}
                  </select>
                  <Button
                    className="w-full h-12 font-bold"
                    onClick={() => redeemStampRewardMutation.mutate()}
                    disabled={!selectedRewardProductId || redeemStampRewardMutation.isPending}
                    data-testid="button-redeem-stamp-reward"
                  >
                    {redeemStampRewardMutation.isPending ? tc("جارٍ الاسترداد...", "Redeeming...") : tc("استرداد المنتج المجاني", "Redeem free product")}
                  </Button>
                </>
              ) : (
                <p className="text-sm text-white/60">{tc("لا توجد مشتريات مكتملة مؤهلة للاختيار بعد.", "No completed eligible purchases are available to choose from yet.")}</p>
              )}
            </div>
          </div>
        )}
        {redeemedProductName && (
          <div className="px-4 mb-7" role="status" data-testid="stamp-reward-claim">
            <div className="rounded-2xl p-4" style={{ background: "rgba(45,155,110,0.12)", border: "1px solid rgba(45,155,110,0.3)" }}>
              <p className="font-bold text-white">{tc("مكافأتك جاهزة للاستلام", "Your reward is ready to collect")}</p>
              <p className="text-sm mt-1 text-white/70">{redeemedProductName}</p>
              <p className="text-xs mt-2 text-white/55">{tc("اعرض هذه الصفحة للكاشير عند استلام المنتج.", "Show this page to the cashier when collecting it.")}</p>
            </div>
          </div>
        )}

        {/* ── QR Code ── */}
        {qrCodeUrl ? (
          <div className="flex flex-col items-center mb-6 px-4" data-testid="barcode-section">
            <div style={{ background: "#fff", borderRadius: 20, padding: 16, boxShadow: "0 10px 50px rgba(0,0,0,0.6)", display: "inline-block" }}>
              <img src={qrCodeUrl} alt="QR Code" style={{ width: 180, height: 180, display: "block" }} data-testid="img-qr-code" />
            </div>
            <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 11, marginTop: 10 }}>
              {tc("امسح لتسجيل نقاطك", "Scan to collect points")}
            </p>
          </div>
        ) : card ? (
          <div className="flex justify-center mb-6">
            <div className="w-6 h-6 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: brandGreen, borderTopColor: "transparent" }} />
          </div>
        ) : null}

        {/* ── Action Buttons ── */}
        <div className="px-4 flex flex-col gap-3">

          {/* Wallet section */}
          {isIOS ? (
            /* ── Apple Wallet button (iOS only) ── */
            <button
              onClick={handleAddToAppleWallet}
              disabled={addingToWallet}
              data-testid="button-add-apple-wallet"
              style={{
                display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
                width: "100%", height: 58, borderRadius: 18,
                background: addingToWallet
                  ? "rgba(255,255,255,0.04)"
                  : "linear-gradient(135deg, #000 0%, #1c1c1e 60%, #111 100%)",
                color: "#fff",
                border: "1px solid rgba(255,255,255,0.14)",
                boxShadow: addingToWallet ? "none" : "0 6px 28px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.07)",
                cursor: addingToWallet ? "wait" : "pointer",
                fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", sans-serif',
                transition: "all 0.2s ease",
                opacity: addingToWallet ? 0.6 : 1,
                fontSize: 16, fontWeight: 500,
                letterSpacing: "-0.01em",
              }}
            >
              {addingToWallet ? (
                <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin border-white/50" />
              ) : (
                <svg width="20" height="24" viewBox="0 0 814 1000" fill="white" style={{ flexShrink: 0 }}>
                  <path d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76 0-103.7 40.8-165.9 40.8s-105-37.6-155.5-127.4C46 790.7 0 663 0 541.8c0-207.5 135.4-317.3 268.5-317.3 71 0 130.3 46.4 174.1 46.4 42.8 0 109.7-49.2 192.7-49.2 31 0 108.2 2.6 168.1 80.6zM552.5 80.3c34.3-41.7 57.8-97.3 57.8-152.9 0-5.8-.7-11.7-1.3-17.5-55.2 2-120.2 37-158.6 83.5-33.7 39.5-63.7 94.8-63.7 151.1 0 6.4.7 12.9 1.3 14.9 3.2.7 8.4 1.3 13.6 1.3 49.8 0 109.7-33.1 150.9-80.4z" />
                </svg>
              )}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", lineHeight: 1.2 }}>
                {!addingToWallet && (
                  <span style={{ fontSize: 11, opacity: 0.55, fontWeight: 400, letterSpacing: "0.02em" }}>
                    {tc("أضف إلى", "Add to")}
                  </span>
                )}
                <span style={{ fontSize: addingToWallet ? 15 : 18, fontWeight: 600 }}>
                  {addingToWallet ? tc("جارٍ التحضير...", "Preparing…") : "Apple Wallet"}
                </span>
              </div>
            </button>
          ) : (
            /* ── Android / non-iOS: download .pkpass note ── */
            <div style={{
              background: "rgba(45,155,110,0.06)",
              border: "1px solid rgba(45,155,110,0.18)",
              borderRadius: 16, padding: "14px 16px",
              display: "flex", alignItems: "center", gap: 14,
            }}>
              <div style={{
                width: 42, height: 42, borderRadius: 12, flexShrink: 0,
                background: "rgba(45,155,110,0.12)",
                border: "1px solid rgba(45,155,110,0.2)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                <Wallet size={20} color="#2D9B6E" />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ color: "#2D9B6E", fontWeight: 700, fontSize: 13, margin: "0 0 2px" }}>
                  {tc("بطاقة الولاء الرقمية", "Digital Loyalty Card")}
                </p>
                <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 11, margin: 0, lineHeight: 1.5 }}>
                  {tc(
                    "استخدم رمز QR أعلاه لتسجيل نقاطك في الفرع مباشرةً",
                    "Use the QR code above to collect points at any branch"
                  )}
                </p>
              </div>
            </div>
          )}

          {/* Transfer Points */}
          {points > 0 && (
            <div>
              {!showTransfer ? (
                <button
                  onClick={() => setShowTransfer(true)}
                  data-testid="button-open-transfer"
                  style={{
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                    width: "100%", height: 52, borderRadius: 14, background: "none",
                  border: "1px solid rgba(45,155,110,0.35)", color: brandGreen,
                    cursor: "pointer", fontSize: 14, fontWeight: 600,
                    transition: "all 0.2s",
                  }}
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  {tc("تحويل نقاط لصديق", "Transfer points to friend")}
                </button>
              ) : (
                <div style={{ background: "rgba(45,155,110,0.06)", border: "1px solid rgba(45,155,110,0.2)", borderRadius: 16, padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
                  <p style={{ color: brandGreen, fontSize: 13, fontWeight: 700, margin: 0 }}>
                    {tc("تحويل النقاط", "Transfer Points")}
                  </p>
                  <div className="space-y-1">
                    <Label className="text-white/50 text-xs">{tc("رقم جوال المستلم", "Recipient Phone")}</Label>
                    <Input placeholder="05xxxxxxxx" value={transferPhone} onChange={(e) => setTransferPhone(e.target.value)} dir="ltr"
                      className="bg-white/5 border-white/10 text-white placeholder:text-white/20 h-11 rounded-xl" data-testid="input-transfer-phone" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-white/50 text-xs">{tc("عدد النقاط", "Points")}</Label>
                    <Input type="number" placeholder={tc("أدخل عدد النقاط", "Enter points")} value={transferPoints} onChange={(e) => setTransferPoints(e.target.value)}
                      min={1} max={points} className="bg-white/5 border-white/10 text-white placeholder:text-white/20 h-11 rounded-xl" data-testid="input-transfer-points" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-white/50 text-xs">{tc("كلمة المرور", "Password")}</Label>
                    <Input type="password" placeholder={tc("كلمة المرور", "Password")} value={transferPin} onChange={(e) => setTransferPin(e.target.value)}
                      className="bg-white/5 border-white/10 text-white placeholder:text-white/20 h-11 rounded-xl" data-testid="input-transfer-pin" />
                  </div>
                  <div className="flex gap-2">
                    <Button className="flex-1 h-11 rounded-xl font-bold" style={{ background: brandGreen, color: "#fff" }}
                      onClick={handleTransfer} disabled={transferMutation.isPending || !transferPhone || !transferPoints} data-testid="button-confirm-transfer">
                      {transferMutation.isPending ? tc("جاري...", "Sending...") : tc("تأكيد التحويل", "Confirm")}
                    </Button>
                    <Button variant="outline" className="h-11 rounded-xl border-white/10 text-white/50 hover:bg-white/5"
                      onClick={() => setShowTransfer(false)} data-testid="button-cancel-transfer">
                      {tc("إلغاء", "Cancel")}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </CustomerLayout>
  );
}
