export const MAX_LOGO_BYTES = 1024 * 1024;
export function validateLogoFile(file: { type: string; size: number }): string | null {
  if (!["image/png", "image/jpeg"].includes(file.type)) return "Selecciona una imagen PNG o JPG.";
  if (file.size > MAX_LOGO_BYTES) return "El logotipo debe pesar como máximo 1 MB.";
  return null;
}
export function logoDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("No se pudo leer la imagen."));
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.readAsDataURL(file);
  });
}
export async function prepareCompanyLogo(value: string): Promise<string | null> {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^data:image\/(png|jpeg);base64,/.test(trimmed)) return trimmed;
  const url = new URL(trimmed);
  if (url.protocol !== "https:") throw new Error("Usa un enlace HTTPS o sube una imagen.");
  // Fetch only in the browser; the PDF builder never fetches user-controlled URLs.
  const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("No se pudo cargar el enlace. Sube el archivo PNG o JPG.");
  const blob = await response.blob();
  const error = validateLogoFile(blob);
  if (error) throw new Error(error);
  return logoDataUrl(blob);
}