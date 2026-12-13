import { useState } from "react";
import { Upload, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { logoDataUrl, validateLogoFile } from "@/lib/company-logo";

export function CompanyLogoEditor({ value, onChange, disabled }: { value: string; onChange: (value: string) => void; disabled: boolean }) {
  const [error, setError] = useState("");
  return <div className="space-y-3 sm:col-span-2">
    <label htmlFor="company-logo-url" className="text-sm font-medium">Logotipo corporativo</label>
    <div className="flex flex-wrap items-center gap-4">
      {value && <img key={value} src={value} alt="Vista previa del logotipo" className="h-20 w-40 rounded-md border bg-card p-2 object-contain" referrerPolicy="no-referrer" onError={() => setError("No se pudo mostrar la imagen. Revisa el enlace o sube el archivo.")} />}
      <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-primary">
        <Upload className="size-4" /> Subir logotipo
        <Input aria-label="Subir logotipo corporativo" type="file" accept="image/png,image/jpeg" className="sr-only" disabled={disabled} onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          const validation = validateLogoFile(file);
          if (validation) { setError(validation); return; }
          try { onChange(await logoDataUrl(file)); setError(""); } catch { setError("No se pudo leer la imagen."); }
          event.target.value = "";
        }} />
      </label>
      {value && <Button type="button" variant="ghost" size="icon" title="Quitar logotipo" aria-label="Quitar logotipo" disabled={disabled} onClick={() => { onChange(""); setError(""); }}><Trash2 /></Button>}
    </div>
    <Input id="company-logo-url" aria-label="Enlace del logotipo" type="url" placeholder="https://empresa.com/logotipo.png" disabled={disabled} value={value.startsWith("data:") ? "" : value} onChange={(event) => { onChange(event.target.value); setError(""); }} />
    <p className="text-xs text-muted-foreground">PNG o JPG · Máximo 1 MB</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}