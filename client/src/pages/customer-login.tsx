import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { User, Phone, Zap, Star, ChevronRight, MessageCircle, ArrowLeft, KeyRound, Loader2 } from "lucide-react";
import clunyLogo from "@assets/cluny-logo-customer.png";
import { customerStorage } from "@/lib/customer-storage";
import { useToast } from "@/hooks/use-toast";
import { useTranslate } from "@/lib/useTranslate";
import { useCustomer } from "@/contexts/CustomerContext";

type Mode = 'choice' | 'quick' | 'whatsapp';

export default function CustomerLogin() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const tc = useTranslate();
  const { setCustomer } = useCustomer();
  const [mode, setMode] = useState<Mode>('choice');
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [requiresName, setRequiresName] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.title = tc("CLUNY CAFE — ادخل الآن", "CLUNY CAFE — Enter Now");
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', tc('تسجيل دخول عملاء CLUNY CAFE — سجّل أو اطلب بسرعة', 'CLUNY CAFE customer login — sign up or order quickly'));
  }, [tc]);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  const handleSendWhatsAppCode = async () => {
    const cleanPhone = phone.replace(/\D/g, '').replace(/^0/, '');
    if (!/^5\d{8}$/.test(cleanPhone)) {
      toast({
        variant: "destructive",
        title: tc("رقم الجوال غير صحيح", "Invalid phone number"),
        description: tc("أدخل 9 أرقام تبدأ بـ 5", "Enter 9 digits starting with 5"),
      });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/customers/whatsapp-otp/request", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanPhone }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || tc("تعذر إرسال الرمز", "Could not send the code"));

      setPhone(cleanPhone);
      setOtp("");
      setOtpSent(true);
      setRequiresName(false);
      setResendSeconds(Number(result.resendAfterSeconds) || 60);
      toast({
        title: tc("تحقق من WhatsApp", "Check WhatsApp"),
        description: tc("أرسلنا رمزًا صالحًا لمدة 5 دقائق إذا كان الرقم صحيحًا.", "A code valid for 5 minutes was sent if the number is valid."),
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: tc("تعذر إرسال رمز التحقق", "Could not send verification code"),
        description: error.message || tc("حاول مرة أخرى بعد قليل", "Please try again shortly"),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyWhatsAppCode = async () => {
    const cleanPhone = phone.replace(/\D/g, '').replace(/^0/, '');
    if (!/^5\d{8}$/.test(cleanPhone) || !/^\d{6}$/.test(otp)) {
      toast({
        variant: "destructive",
        title: tc("بيانات التحقق غير مكتملة", "Verification details are incomplete"),
        description: tc("أدخل رقم الجوال ورمزًا من 6 أرقام", "Enter your phone number and the 6-digit code"),
      });
      return;
    }
    if (requiresName && name.trim().length < 2) {
      toast({
        variant: "destructive",
        title: tc("الاسم مطلوب", "Name required"),
        description: tc("أدخل اسمًا من حرفين على الأقل لإنشاء الحساب", "Enter a name of at least 2 characters to create an account"),
      });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/customers/whatsapp-otp/verify", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: cleanPhone,
          code: otp,
          ...(requiresName ? { name: name.trim() } : {}),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (result.requiresName) {
        setRequiresName(true);
        toast({
          title: tc("تم التحقق من رقمك", "Phone verified"),
          description: tc("أدخل اسمك لإكمال إنشاء الحساب.", "Enter your name to finish creating your account."),
        });
        return;
      }
      if (!response.ok) throw new Error(result.error || tc("تعذر التحقق من الرمز", "Could not verify the code"));
      if (!result.customer) throw new Error(tc("استجابة تسجيل الدخول غير مكتملة", "Login response was incomplete"));

      customerStorage.clearGuestInfo();
      customerStorage.setGuestMode(false);
      setCustomer(result.customer);
      toast({
        title: tc("أهلًا بك", "Welcome"),
        description: tc(`مرحبًا ${result.customer.name}`, `Welcome, ${result.customer.name}`),
      });
      setOtp("");
      setLocation("/menu");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: tc("تعذر تسجيل الدخول", "Could not sign in"),
        description: error.message || tc("تحقق من الرمز وحاول مجددًا", "Check the code and try again"),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleQuickOrder = () => {
    const trimName = name.trim();
    const trimPhone = phone.trim().replace(/\s/g, '');

    if (!trimName || trimName.length < 2) {
      toast({ variant: "destructive", title: tc("الاسم مطلوب", "Name Required"), description: tc("أدخل اسمك (حرفان على الأقل)", "Enter your name (at least 2 characters)") });
      return;
    }
    if (!trimPhone || trimPhone.length !== 9 || !trimPhone.startsWith('5')) {
      toast({ variant: "destructive", title: tc("رقم الجوال غير صحيح", "Invalid Phone"), description: tc("أدخل 9 أرقام تبدأ بـ 5", "Enter 9 digits starting with 5") });
      return;
    }

    setLoading(true);
    customerStorage.setGuestInfo(trimName, trimPhone);
    customerStorage.setGuestMode(true);
    toast({ title: tc("أهلاً ", "Welcome ") + trimName, description: tc("اختر مشروبك وأكمل الطلب", "Choose your drink and complete your order") });
    setLocation("/menu");
  };

  if (mode === 'choice') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background via-primary/5 to-background flex flex-col items-center justify-center p-4">
        <div className="text-center mb-8">
          <div className="flex flex-col items-center gap-2 mb-2">
            <img src={clunyLogo} alt="CLUNY CAFE" className="h-16 object-contain" />
            <h1 className="text-3xl font-bold font-playfair text-foreground">CLUNY CAFE</h1>
          </div>
          <p className="text-muted-foreground text-lg font-cairo">{tc("لكل لحظة قهوة ، لحظة نجاح", "For every coffee moment, a moment of success")}</p>
        </div>

        <div className="w-full max-w-md space-y-3">
          <Card className="bg-card border-border/50 backdrop-blur shadow-lg">
            <CardHeader className="text-center pb-3">
              <CardTitle className="text-2xl text-foreground font-playfair">{tc("مرحباً بك", "Welcome")}</CardTitle>
              <CardDescription className="text-muted-foreground">{tc("اختر طريقة المتابعة", "Choose how to continue")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                onClick={() => setMode('whatsapp')}
                className="w-full h-14 bg-gradient-to-r from-accent to-accent/90 hover:from-accent/95 hover:to-accent/85 text-accent-foreground text-base font-semibold"
                data-testid="button-login"
              >
                <MessageCircle className="ml-2 w-5 h-5" />
                <div className="text-right flex-1">
                  <div>{tc("الدخول أو التسجيل عبر WhatsApp", "Sign in or register with WhatsApp")}</div>
                  <div className="text-xs opacity-80 font-normal">{tc("تحقق آمن برمز على رقم جوالك", "Secure verification code sent to your phone")}</div>
                </div>
                <ChevronRight className="w-4 h-4 opacity-60" />
              </Button>

              <button
                type="button"
                onClick={() => setLocation("/auth")}
                className="w-full py-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
                data-testid="button-password-login"
              >
                {tc("استخدم البريد أو كلمة المرور بدلًا من ذلك", "Use email or password instead")}
              </button>

              <div className="relative flex items-center gap-3 py-1">
                <div className="flex-1 h-px bg-border" />
                <span className="text-xs text-muted-foreground">{tc("أو", "or")}</span>
                <div className="flex-1 h-px bg-border" />
              </div>

              <Button
                onClick={() => setMode('quick')}
                variant="outline"
                className="w-full h-14 border-primary/30 text-foreground hover:bg-primary/5 text-base"
                data-testid="button-quick-order"
              >
                <Zap className="ml-2 w-5 h-5 text-accent" />
                <div className="text-right flex-1">
                  <div>{tc("طلب سريع بدون تسجيل", "Quick Order Without Registration")}</div>
                  <div className="text-xs text-muted-foreground font-normal">{tc("اسمك ورقمك فقط • الدفع بالبطاقة", "Name & phone only • Card payment")}</div>
                </div>
                <ChevronRight className="w-4 h-4 opacity-40" />
              </Button>
            </CardContent>
          </Card>

          <div className="flex items-center justify-center gap-2 text-center">
            <Star className="w-4 h-4 text-accent" />
            <p className="text-muted-foreground text-sm font-cairo">
              {tc("التسجيل يتيح لك: بطاقة ولاء • نقاط مكافآت • متابعة طلباتك", "Registration gives you: loyalty card • reward points • order tracking")}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'whatsapp') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background via-primary/5 to-background flex flex-col items-center justify-center p-4">
        <Card className="w-full max-w-md bg-card border-border/50 backdrop-blur shadow-lg">
          <CardHeader className="text-center">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setMode('choice');
                setOtpSent(false);
                setOtp("");
                setRequiresName(false);
              }}
              className="self-start h-9 px-2 text-muted-foreground"
              data-testid="button-back-to-login-options"
            >
              <ArrowLeft className="w-4 h-4 ml-1" />
              {tc("رجوع", "Back")}
            </Button>
            <div className="flex items-center justify-center gap-2 mb-1">
              <MessageCircle className="w-7 h-7 text-accent" />
              <CardTitle className="text-2xl text-foreground font-playfair">{tc("الدخول عبر WhatsApp", "Sign in with WhatsApp")}</CardTitle>
            </div>
            <CardDescription className="text-muted-foreground">
              {tc("سجّل الدخول أو أنشئ حسابًا برقم جوالك الموثق.", "Sign in or create an account with your verified phone number.")}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="whatsapp-phone" className="text-foreground mb-1.5 block">
                {tc("رقم الجوال السعودي", "Saudi mobile number")}
              </Label>
              <div className="relative">
                <Phone className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-accent" />
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground font-mono">+966</div>
                <Input
                  id="whatsapp-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="5xxxxxxxx"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').replace(/^0/, '').slice(0, 9))}
                  onKeyDown={(event) => event.key === "Enter" && !otpSent && handleSendWhatsAppCode()}
                  disabled={otpSent || loading}
                  maxLength={9}
                  dir="ltr"
                  className="bg-input border-border text-foreground placeholder:text-muted-foreground/50 pr-10 pl-14"
                  data-testid="input-whatsapp-phone"
                />
              </div>
            </div>

            {!otpSent ? (
              <Button
                type="button"
                onClick={handleSendWhatsAppCode}
                disabled={loading}
                className="w-full h-12 bg-gradient-to-r from-accent to-accent/90 text-accent-foreground font-semibold"
                data-testid="button-send-whatsapp-code"
              >
                {loading ? <Loader2 className="w-4 h-4 ml-2 animate-spin" /> : <MessageCircle className="w-4 h-4 ml-2" />}
                {tc("إرسال رمز التحقق", "Send verification code")}
              </Button>
            ) : (
              <>
                <div>
                  <Label htmlFor="whatsapp-otp" className="text-foreground mb-1.5 block">
                    {tc("رمز التحقق", "Verification code")}
                  </Label>
                  <div className="relative">
                    <KeyRound className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-accent" />
                    <Input
                      id="whatsapp-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="••••••"
                      value={otp}
                      onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                      onKeyDown={(event) => event.key === "Enter" && handleVerifyWhatsAppCode()}
                      maxLength={6}
                      dir="ltr"
                      className="bg-input border-border text-foreground tracking-[0.35em] text-center font-mono text-lg"
                      data-testid="input-whatsapp-otp"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {tc("لا تشارك الرمز مع أي شخص. تنتهي صلاحيته بعد 5 دقائق.", "Do not share the code. It expires after 5 minutes.")}
                  </p>
                </div>

                {requiresName && (
                  <div>
                    <Label htmlFor="whatsapp-name" className="text-foreground mb-1.5 block">
                      {tc("اسمك", "Your name")}
                    </Label>
                    <Input
                      id="whatsapp-name"
                      type="text"
                      autoComplete="name"
                      maxLength={80}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      onKeyDown={(event) => event.key === "Enter" && handleVerifyWhatsAppCode()}
                      placeholder={tc("أدخل اسمك", "Enter your name")}
                      data-testid="input-whatsapp-name"
                    />
                  </div>
                )}

                <Button
                  type="button"
                  onClick={handleVerifyWhatsAppCode}
                  disabled={loading || otp.length !== 6}
                  className="w-full h-12 bg-gradient-to-r from-accent to-accent/90 text-accent-foreground font-semibold"
                  data-testid="button-verify-whatsapp-code"
                >
                  {loading ? <Loader2 className="w-4 h-4 ml-2 animate-spin" /> : <User className="w-4 h-4 ml-2" />}
                  {requiresName ? tc("إنشاء الحساب والدخول", "Create account and sign in") : tc("تحقق وتسجيل الدخول", "Verify and sign in")}
                </Button>

                <div className="flex items-center justify-between gap-3 text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setOtp("");
                      setRequiresName(false);
                      setResendSeconds(0);
                    }}
                    className="text-muted-foreground hover:text-foreground"
                    data-testid="button-change-whatsapp-number"
                  >
                    {tc("تغيير الرقم", "Change number")}
                  </button>
                  <button
                    type="button"
                    onClick={handleSendWhatsAppCode}
                    disabled={loading || resendSeconds > 0}
                    className="text-primary disabled:text-muted-foreground disabled:cursor-not-allowed"
                    data-testid="button-resend-whatsapp-code"
                  >
                    {resendSeconds > 0
                      ? tc(`إعادة الإرسال بعد ${resendSeconds} ث`, `Resend in ${resendSeconds}s`)
                      : tc("إعادة إرسال الرمز", "Resend code")}
                  </button>
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => setLocation("/auth")}
              className="w-full pt-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
              data-testid="button-password-login-from-whatsapp"
            >
              {tc("استخدم البريد أو كلمة المرور بدلًا من ذلك", "Use email or password instead")}
            </button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-primary/5 to-background flex flex-col items-center justify-center p-4">
      <Card className="w-full max-w-md bg-card border-border/50 backdrop-blur shadow-lg">
        <CardHeader className="text-center">
          <div className="flex items-center justify-center gap-2 mb-1">
            <Zap className="w-7 h-7 text-accent" />
            <CardTitle className="text-2xl text-foreground font-playfair">{tc("طلب سريع", "Quick Order")}</CardTitle>
          </div>
          <CardDescription className="text-muted-foreground">
            {tc("أدخل اسمك ورقمك لمتابعة الطلب", "Enter your name and number to continue")}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          <div>
            <Label htmlFor="quick-name" className="text-foreground mb-1.5 block">{tc("الاسم", "Name")}</Label>
            <div className="relative">
              <User className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="quick-name"
                type="text"
                placeholder={tc("اسمك الكريم", "Your name")}
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleQuickOrder()}
                className="bg-input border-border text-foreground placeholder:text-muted-foreground/50 pr-10"
                data-testid="input-quick-name"
                autoFocus
              />
            </div>
          </div>

          <div>
            <Label htmlFor="quick-phone" className="text-foreground mb-1.5 block">{tc("رقم الجوال (9 أرقام تبدأ بـ 5)", "Mobile number (9 digits starting with 5)")}</Label>
            <div className="relative">
              <Phone className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-accent" />
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground font-mono">+966</div>
              <Input
                id="quick-phone"
                type="tel"
                placeholder="5xxxxxxxx"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 9))}
                onKeyDown={(e) => e.key === 'Enter' && handleQuickOrder()}
                className="bg-input border-border text-foreground placeholder:text-muted-foreground/50 pr-10 pl-14"
                data-testid="input-quick-phone"
              />
            </div>
          </div>

          <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg p-3 text-sm text-amber-800 dark:text-amber-300">
            <p className="font-semibold mb-0.5">{tc("ملاحظة", "Note")}</p>
            <p>{tc("الطلب السريع لا يشمل نقاط الولاء. يمكنك التسجيل لاحقاً بنفس رقم الجوال وسيتم ربط طلباتك تلقائياً.", "Quick orders don't include loyalty points. You can register later with the same number and your orders will be linked automatically.")}</p>
          </div>

          <div className="space-y-2 pt-1">
            <Button
              onClick={handleQuickOrder}
              disabled={loading}
              className="w-full h-12 bg-gradient-to-r from-accent to-accent/90 hover:from-accent/95 hover:to-accent/85 text-accent-foreground font-semibold"
              data-testid="button-confirm-quick"
            >
              <Zap className="w-4 h-4 ml-2" />
              {tc("متابعة للقائمة", "Continue to Menu")}
            </Button>

            <Button
              onClick={() => setMode('choice')}
              variant="ghost"
              className="w-full text-foreground/70 hover:text-foreground hover:bg-primary/10"
              data-testid="button-back-quick"
            >
              {tc("رجوع", "Back")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
