import assert from "node:assert/strict";
import test from "node:test";
import { summarizePriceSeries } from "../public/market-analysis.js";

test("summarizes historical price changes and drawdown without forecasting", () => {
  const summary = summarizePriceSeries({
    asset: "Contoh",
    interval: "per jam, data lokal",
    pricesText: "100\n120\n90",
  });

  assert.match(summary, /Interval dan sumber: per jam, data lokal/);
  assert.match(summary, /Perubahan antara harga pertama dan terakhir: -10\.00%/);
  assert.match(summary, /Pergerakan antar-harga: 1 naik, 1 turun, 0 tetap/);
  assert.match(summary, /Penurunan terbesar dari puncak sebelumnya dalam sampel: -25\.00%/);
  assert.match(summary, /bukan prediksi/);
});

test("accepts comma and semicolon separators and rejects invalid or excessive prices", () => {
  assert.match(summarizePriceSeries({ pricesText: "1, 2; 3" }), /3 \(input/);
  assert.throws(() => summarizePriceSeries({ pricesText: "100, nope, 110" }), /angka positif/);
  assert.throws(() => summarizePriceSeries({ pricesText: "100, 0" }), /angka positif/);
  assert.throws(
    () => summarizePriceSeries({ pricesText: "1e-300, 1e308" }),
    /Rentang harga terlalu besar/,
  );
  assert.throws(() => summarizePriceSeries({ pricesText: "100" }), /2 sampai 100/);
  assert.throws(
    () => summarizePriceSeries({ pricesText: Array(101).fill("10").join(",") }),
    /2 sampai 100/,
  );
});
