const MAX_PRICES = 100;

function formatPercent(value) {
  const rounded = Math.abs(value) < 0.005 ? 0 : value;
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(2)}%`;
}

export function summarizePriceSeries({ asset, interval, pricesText }) {
  if (typeof pricesText !== "string") {
    throw new TypeError("Masukkan daftar harga sebagai teks.");
  }

  const tokens = pricesText.trim().split(/[\s,;]+/).filter(Boolean);
  if (tokens.length < 2 || tokens.length > MAX_PRICES) {
    throw new RangeError(`Masukkan 2 sampai ${MAX_PRICES} harga, dari yang paling lama ke terbaru.`);
  }

  const prices = tokens.map(Number);
  if (
    tokens.some((token) => !/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(token)) ||
    prices.some((price) => !Number.isFinite(price) || price <= 0)
  ) {
    throw new TypeError("Setiap harga harus berupa angka positif yang valid.");
  }

  const first = prices[0];
  const last = prices.at(-1);
  const change = ((last / first) - 1) * 100;
  if (!Number.isFinite(change)) {
    throw new RangeError("Rentang harga terlalu besar untuk dihitung dengan aman.");
  }
  const high = Math.max(...prices);
  const low = Math.min(...prices);
  let peak = prices[0];
  let maxDrawdown = 0;
  let rising = 0;
  let falling = 0;
  let unchanged = 0;

  for (let index = 1; index < prices.length; index += 1) {
    const price = prices[index];
    if (price > prices[index - 1]) rising += 1;
    else if (price < prices[index - 1]) falling += 1;
    else unchanged += 1;
    peak = Math.max(peak, price);
    maxDrawdown = Math.max(maxDrawdown, ((peak - price) / peak) * 100);
  }

  const cleanAsset =
    typeof asset === "string" ? asset.replace(/[\r\n\t]/g, " ").trim().slice(0, 40) : "";
  const cleanInterval =
    typeof interval === "string" ? interval.replace(/[\r\n\t]/g, " ").trim().slice(0, 80) : "";

  return [
    `Aset: ${cleanAsset || "tidak disebutkan"}`,
    `Interval dan sumber: ${cleanInterval || "tidak disebutkan; tidak diverifikasi"}`,
    `Jumlah harga berurutan: ${prices.length} (input dari paling lama ke terbaru; sumber dan waktu tidak diverifikasi)`,
    `Perubahan antara harga pertama dan terakhir: ${formatPercent(change)}`,
    `Rentang input: ${low} sampai ${high}`,
    `Pergerakan antar-harga: ${rising} naik, ${falling} turun, ${unchanged} tetap`,
    `Penurunan terbesar dari puncak sebelumnya dalam sampel: ${formatPercent(-maxDrawdown)}`,
    "Ini ringkasan historis sederhana, bukan prediksi, rekomendasi beli/jual, atau jaminan hasil.",
  ].join("\n");
}
