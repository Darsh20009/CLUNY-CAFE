import { useState } from "react";
import { PlanGate } from "@/components/plan-gate";
import { useTranslate, tc } from "@/lib/useTranslate";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { AdminLoadError } from "@/components/admin-load-error";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Key, Copy, Plus, Trash2, Code2, Globe, ShieldCheck, ArrowLeft } from "lucide-react";
import { useLocation } from "wouter";

const API_ENDPOINTS = [
  { method: "GET", path: "/api/v1/menu", description: tc("قراءة قائمة المنتجات", "Read the product menu"), auth: "api_key" },
  { method: "GET", path: "/api/v1/menu/:id", description: tc("قراءة منتج محدد", "Read one menu item"), auth: "api_key" },
  { method: "GET", path: "/api/v1/orders", description: tc("قراءة الطلبات", "Read orders"), auth: "api_key" },
  { method: "GET", path: "/api/v1/orders/:id", description: tc("قراءة طلب محدد", "Read one order"), auth: "api_key" },
  { method: "POST", path: "/api/v1/orders", description: tc("إنشاء طلب", "Create an order"), auth: "api_key" },
  { method: "GET", path: "/api/v1/customers", description: tc("قراءة العملاء", "Read customers"), auth: "api_key" },
  { method: "GET", path: "/api/v1/loyalty/cards/:phone", description: tc("قراءة بطاقة الولاء", "Read a loyalty card"), auth: "api_key" },
  { method: "POST", path: "/api/v1/loyalty/cards/:phone/points", description: tc("إضافة نقاط الولاء", "Add loyalty points"), auth: "api_key" },
  { method: "GET", path: "/api/v1/inventory", description: tc("قراءة المخزون", "Read inventory"), auth: "api_key" },
  { method: "PATCH", path: "/api/v1/inventory/:id", description: tc("تعديل المخزون", "Update inventory"), auth: "api_key" },
];

const methodColors: Record<string, string> = {
  GET: "bg-blue-100 text-blue-700 border-blue-200",
  POST: "bg-primary/10 text-primary border-primary/20",
  PUT: "bg-amber-100 text-amber-700 border-amber-200",
  DELETE: "bg-red-100 text-red-700 border-red-200",
  PATCH: "bg-purple-100 text-purple-700 border-purple-200",
};

const authColors: Record<string, string> = {
  none: "bg-gray-100 text-gray-600",
  session: "bg-blue-50 text-blue-600",
  customer: "bg-primary/10 text-primary",
  employee: "bg-amber-50 text-amber-700",
  manager: "bg-purple-50 text-purple-700",
  api_key: "bg-purple-50 text-purple-700",
};

interface ApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt?: string;
  scopes: string[];
  environment: "live" | "test";
  rateLimit: number;
  isActive: boolean;
  expiresAt?: string;
  plainKey?: string;
}

const API_KEY_SCOPES = [
  { key: "menu:read", label: "قراءة القائمة" },
  { key: "orders:read", label: "قراءة الطلبات" },
  { key: "orders:write", label: "إنشاء وتعديل الطلبات" },
  { key: "customers:read", label: "قراءة العملاء" },
  { key: "loyalty:read", label: "قراءة الولاء" },
  { key: "loyalty:write", label: "إدارة الولاء" },
  { key: "inventory:read", label: "قراءة المخزون" },
  { key: "inventory:write", label: "تعديل المخزون" },
  { key: "*", label: "كل الصلاحيات" },
];

export default function ApiManagement() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [showCreateKey, setShowCreateKey] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<string[]>(["menu:read", "orders:read"]);
  const [keyEnvironment, setKeyEnvironment] = useState<"live" | "test">("test");
  const [newlyCreatedKey, setNewlyCreatedKey] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"keys" | "docs">("keys");

  const apiKeysQuery = useQuery<ApiKey[]>({
    queryKey: ["/api/ecosystem/api-keys"],
  });
  const apiKeys = apiKeysQuery.data ?? [];

  const createKeyMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/ecosystem/api-keys", {
        name: newKeyName.trim(),
        scopes: selectedScopes,
        environment: keyEnvironment,
      });
      return response.json() as Promise<ApiKey>;
    },
    onSuccess: (createdKey: ApiKey) => {
      setNewlyCreatedKey(createdKey.plainKey ?? "");
      setNewKeyName("");
      setShowCreateKey(false);
      queryClient.invalidateQueries({ queryKey: ["/api/ecosystem/api-keys"] });
      toast({ title: "تم إنشاء المفتاح", description: "انسخ المفتاح الآن؛ لن يظهر كاملاً مرة أخرى." });
    },
    onError: (error: Error) => {
      toast({ title: "تعذر إنشاء المفتاح", description: error.message, variant: "destructive" });
    },
  });

  const deleteKeyMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/ecosystem/api-keys/${encodeURIComponent(id)}`);
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ecosystem/api-keys"] });
      toast({ title: "تم حذف المفتاح" });
    },
    onError: (error: Error) => {
      toast({ title: "تعذر حذف المفتاح", description: error.message, variant: "destructive" });
    },
  });

  const createKey = () => {
    if (!newKeyName.trim()) return toast({ variant: "destructive", title: "أدخل اسم المفتاح" });
    if (selectedScopes.length === 0) return toast({ variant: "destructive", title: "اختر صلاحية واحدة على الأقل" });
    createKeyMutation.mutate();
  };

  const deleteKey = (id: string) => {
    deleteKeyMutation.mutate(id);
  };

  const copyToClipboard = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(id);
      setTimeout(() => setCopiedKey(null), 2000);
      toast({ title: "تم النسخ" });
    } catch {
      toast({ title: "تعذر النسخ", description: "انسخ النص يدوياً من الحقل.", variant: "destructive" });
    }
  };

  const baseUrl = window.location.origin;

  return (
    <PlanGate feature="apiAccess">
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => setLocation("/admin/dashboard")} data-testid="btn-back">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-black text-foreground">إدارة API</h1>
            <p className="text-muted-foreground text-sm mt-0.5">مفاتيح الوصول وتوثيق الواجهة البرمجية</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="gap-1.5 text-primary border-primary/30 bg-primary/5">
            <Globe className="w-3.5 h-3.5" /> {baseUrl}
          </Badge>
        </div>
      </div>

      {newlyCreatedKey && (
        <Card className="border-green-300 bg-green-50/70 dark:border-green-900 dark:bg-green-950/20">
          <CardContent className="space-y-3 p-4">
            <div>
              <p className="font-semibold text-green-900 dark:text-green-200">انسخ مفتاح API الآن</p>
              <p className="text-xs text-green-800 dark:text-green-300">لن يعرض النظام المفتاح كاملاً مرة أخرى. احفظه في مكان آمن ولا تشاركه علناً.</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <code className="min-w-0 flex-1 overflow-x-auto rounded-lg border bg-background p-2 text-xs" dir="ltr">{newlyCreatedKey}</code>
              <Button type="button" onClick={() => void copyToClipboard(newlyCreatedKey, "new-key")}>
                {copiedKey === "new-key" ? <ShieldCheck className="ml-2 h-4 w-4" /> : <Copy className="ml-2 h-4 w-4" />}
                {copiedKey === "new-key" ? "تم النسخ" : "نسخ المفتاح"}
              </Button>
              <Button type="button" variant="outline" onClick={() => setNewlyCreatedKey("")}>إغلاق</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tabs */}
      <div className="flex gap-1 bg-muted rounded-lg p-1 w-fit">
        {(["keys", "docs"] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            data-testid={`tab-api-${tab}`}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-all ${activeTab === tab ? "bg-background shadow text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {tab === "keys" ? "🔑 مفاتيح API" : "📄 التوثيق"}
          </button>
        ))}
      </div>

      {activeTab === "keys" ? (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold text-foreground">مفاتيح الوصول</h2>
            <Button onClick={() => setShowCreateKey(true)} data-testid="button-create-api-key">
              <Plus className="w-4 h-4 ml-2" /> مفتاح جديد
            </Button>
          </div>

          {apiKeysQuery.isError && (
            <AdminLoadError
              title="تعذر تحميل مفاتيح API"
              error={apiKeysQuery.error}
              onRetry={apiKeysQuery.refetch}
            />
          )}

          {apiKeysQuery.isLoading ? (
            <Card className="py-10 text-center text-sm text-muted-foreground">جارٍ تحميل مفاتيح API...</Card>
          ) : apiKeysQuery.isError ? null : apiKeys.length === 0 ? (
            <Card className="text-center py-12">
              <CardContent>
                <Key className="w-12 h-12 mx-auto mb-3 text-muted-foreground/30" />
                <p className="font-semibold text-muted-foreground">لا توجد مفاتيح API بعد</p>
                <p className="text-sm text-muted-foreground mt-1">أنشئ مفتاحاً للوصول البرمجي للنظام</p>
                <Button className="mt-4" onClick={() => setShowCreateKey(true)}>إنشاء مفتاح</Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {apiKeys.map(key => (
                <Card key={key.id} data-testid={`card-api-key-${key.id}`}>
                  <CardContent className="pt-4 pb-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <Key className="w-4 h-4 text-primary" />
                          <span className="font-bold">{key.name}</span>
                          <Badge variant="outline" className={key.isActive ? "text-xs text-primary border-primary/20 bg-primary/5" : "text-xs text-muted-foreground"}>
                            {key.isActive ? "نشط" : "معطل"}
                          </Badge>
                          <Badge variant="secondary" className="text-xs">{key.environment === "test" ? "اختبار" : "مباشر"}</Badge>
                        </div>
                        <div className="flex items-center gap-2 bg-muted rounded-lg px-3 py-2">
                          <code className="text-xs font-mono flex-1 truncate">
                            {key.keyPrefix}{"•".repeat(18)}
                          </code>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          أُنشئ: {new Date(key.createdAt).toLocaleDateString('ar')}
                          {key.lastUsedAt && ` · آخر استخدام: ${new Date(key.lastUsedAt).toLocaleDateString('ar')}`}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">الصلاحيات: {(key.scopes ?? []).join("، ")}</p>
                      </div>
                      <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-600 hover:bg-red-50 shrink-0" onClick={() => deleteKey(key.id)} disabled={deleteKeyMutation.isPending} data-testid={`button-delete-key-${key.id}`}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* API key endpoints */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="w-4 h-4 text-purple-600" /> واجهات API المحمية بمفتاح
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {API_ENDPOINTS.map((ep, i) => (
                <div key={i} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors" data-testid={`api-endpoint-${i}`}>
                  <Badge variant="outline" className={`text-xs font-mono w-14 justify-center shrink-0 ${methodColors[ep.method] || ""}`}>{ep.method}</Badge>
                  <code className="text-xs font-mono text-foreground flex-1 truncate">{ep.path}</code>
                  <span className="text-xs text-muted-foreground hidden md:block flex-1">{ep.description}</span>
                  <Badge variant="outline" className={`text-xs shrink-0 ${authColors[ep.auth] || ""}`}>مفتاح API</Badge>
                  <button onClick={() => void copyToClipboard(`${baseUrl}${ep.path}`, `api-${i}`)} className="text-muted-foreground hover:text-primary" aria-label="نسخ رابط API">
                    {copiedKey === `api-${i}` ? <ShieldCheck className="w-3.5 h-3.5 text-primary" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Code Example */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Code2 className="w-4 h-4 text-primary" /> مثال على الاستخدام
              </CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="bg-muted rounded-lg p-4 text-xs font-mono overflow-x-auto text-left" dir="ltr">
{`// Fetch menu items with an API key
const response = await fetch('${baseUrl}/api/v1/menu', {
  headers: { Authorization: 'Bearer YOUR_API_KEY' }
});
const menu = await response.json();

// Create an order (requires orders:write scope)
const order = await fetch('${baseUrl}/api/v1/orders', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Authorization: 'Bearer YOUR_API_KEY'
  },
  body: JSON.stringify({
    customerName: 'Ahmed',
    items: [{ coffeeItemId: 'item-id', quantity: 1, price: 18 }],
    totalAmount: 18,
    paymentMethod: 'cash',
    channel: 'online'
  })
});`}
              </pre>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Create Key Dialog */}
      <Dialog open={showCreateKey} onOpenChange={setShowCreateKey}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>إنشاء مفتاح API جديد</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <label className="text-sm font-semibold block mb-1">اسم المفتاح</label>
              <Input
                value={newKeyName}
                onChange={e => setNewKeyName(e.target.value)}
                placeholder="مثال: تطبيق الموبايل"
                onKeyDown={e => e.key === "Enter" && createKey()}
                data-testid="input-new-key-name"
              />
            </div>
            <div>
              <label htmlFor="api-key-environment" className="text-sm font-semibold block mb-1">البيئة</label>
              <select
                id="api-key-environment"
                value={keyEnvironment}
                onChange={event => setKeyEnvironment(event.target.value as "live" | "test")}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              >
                <option value="test">اختبار</option>
                <option value="live">مباشر</option>
              </select>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-semibold">الصلاحيات المسموحة لهذا المفتاح</p>
              <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto rounded-lg border p-3 sm:grid-cols-2">
                {API_KEY_SCOPES.map(scope => (
                  <label key={scope.key} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={selectedScopes.includes(scope.key)}
                      onChange={(event) => {
                        setSelectedScopes(current => event.target.checked
                          ? [...current, scope.key]
                          : current.filter(value => value !== scope.key));
                      }}
                      className="accent-primary"
                    />
                    <span>{scope.label}</span>
                    <code className="text-muted-foreground">{scope.key}</code>
                  </label>
                ))}
              </div>
              {selectedScopes.includes("*") && (
                <p className="text-xs text-amber-700">هذا المفتاح سيحصل على جميع الصلاحيات.</p>
              )}
            </div>
            <p className="text-xs text-amber-600 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-2 rounded-lg">
              ⚠️ احفظ المفتاح بعد الإنشاء مباشرة — لن يُعرض كاملاً مجدداً
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateKey(false)}>إلغاء</Button>
            <Button onClick={createKey} disabled={createKeyMutation.isPending} data-testid="button-confirm-create-key">
              {createKeyMutation.isPending ? "جارٍ الإنشاء..." : "إنشاء"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
    </PlanGate>
  );
}
