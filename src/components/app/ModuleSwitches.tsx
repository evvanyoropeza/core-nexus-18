import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toggleFeatureOverride, resetFeatureOverride } from "@/lib/billing.functions";

type Props = {
  tenantId: string;
  labels: Record<string, string>;
  planFeatures: string[];
  overrides: { feature_code: string; enabled: boolean }[];
  canManage: boolean;
};

export function ModuleSwitches({ tenantId, labels, planFeatures, overrides, canManage }: Props) {
  const qc = useQueryClient();
  const toggleFn = useServerFn(toggleFeatureOverride);
  const resetFn = useServerFn(resetFeatureOverride);
  const done = () => qc.invalidateQueries({ queryKey: ["subscription", tenantId] });

  const toggle = useMutation({
    mutationFn: (v: { feature: string; enabled: boolean }) =>
      toggleFn({ data: { tenantId, ...v, reason: "Ajuste manual" } }),
    onSuccess: () => { toast.success("Módulo actualizado"); done(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const reset = useMutation({
    mutationFn: (feature: string) => resetFn({ data: { tenantId, feature } }),
    onSuccess: () => { toast.success("Módulo en modo automático"); done(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const busy = toggle.isPending || reset.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Módulos y licencias</CardTitle>
        <CardDescription>
          Por defecto cada módulo sigue tu plan (automático). Usa el interruptor para forzarlo manualmente.
        </CardDescription>
      </CardHeader>
      <CardContent className="divide-y">
        {Object.entries(labels).map(([code, label]) => {
          const ov = overrides.find((o) => o.feature_code === code);
          const inPlan = planFeatures.includes(code);
          const enabled = ov ? ov.enabled : inPlan;
          return (
            <div key={code} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
              <div className="min-w-0">
                <div className="text-sm font-medium">{label}</div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {ov ? <Badge variant="secondary">Manual</Badge> : <Badge variant="outline">Automático</Badge>}
                  <span>{inPlan ? "Incluido en tu plan" : "No incluido en tu plan"}</span>
                  {ov && canManage && (
                    <Button variant="link" size="sm" className="h-auto p-0 text-xs" disabled={busy}
                      onClick={() => reset.mutate(code)}>
                      Volver a automático
                    </Button>
                  )}
                </div>
              </div>
              <Switch
                checked={enabled}
                disabled={!canManage || busy}
                aria-label={label}
                onCheckedChange={(v) => toggle.mutate({ feature: code, enabled: v })}
              />
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
