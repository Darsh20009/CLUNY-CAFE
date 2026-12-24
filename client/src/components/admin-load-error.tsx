import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/queryClient";
import { useTranslate } from "@/lib/useTranslate";

interface AdminLoadErrorProps {
  title: string;
  error: unknown;
  onRetry: () => Promise<unknown>;
}

export function AdminLoadError({ title, error, onRetry }: AdminLoadErrorProps) {
  const tc = useTranslate();

  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-200 sm:flex-row sm:items-center sm:justify-between"
      data-testid="admin-load-error"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="mt-1 text-xs opacity-80">{getErrorMessage(error, title)}</p>
        </div>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="shrink-0 border-red-300 text-red-900 hover:bg-red-100 dark:border-red-800 dark:text-red-200 dark:hover:bg-red-950"
        onClick={() => void onRetry()}
      >
        <RefreshCw className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
        {tc("إعادة المحاولة", "Retry")}
      </Button>
    </div>
  );
}
