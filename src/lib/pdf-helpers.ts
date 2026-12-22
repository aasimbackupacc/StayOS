export function formatPdfAmount(amount: number): string {
  return `INR ${amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function loadImageMeta(
  dataUrl: string
): Promise<{ width: number; height: number; ext: "png" | "jpeg" } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const lower = dataUrl.slice(0, 40).toLowerCase();
      const ext: "png" | "jpeg" =
        lower.includes("image/jpeg") || lower.includes("image/jpg")
          ? "jpeg"
          : "png";
      resolve({
        width: img.naturalWidth || 400,
        height: img.naturalHeight || 400,
        ext,
      });
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}
