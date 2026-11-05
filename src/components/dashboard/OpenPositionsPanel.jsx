import React, { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { base44 } from "@/api/base44Client";
import { formatPrice } from "@/components/scanner/binanceApi";

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// Pozițiile de paper trading deschise, direct pe Dashboard.
// Aceleași date care alimentează „Expunere" din cardul Risc & Protecție,
// cu preț live și P&L nerealizat. Click pe o poziție → pagina perechii.
export default function OpenPositionsPanel({ onSelectSymbol }) {
  const [user, setUser] = useState(null);
  useEffect(() => { base44.auth.me().then(setUser).catch(() => {}); }, []);

  const { data: openTrades = [] } = useQuery({
    queryKey: ["paper-trades", "open", user?.email],
    queryFn: () => base44.entities.PaperTrade.filter(
      { created_by: user.email, status: "open" }, "-created_date", 50,
    ),
    enabled: !!user?.email,
    refetchInterval: 30000,
  });

  const [prices, setPrices] = useState({});
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await fetch("https://fapi.binance.com/fapi/v1/ticker/price");
        const d = await r.json();
        if (!alive || !Array.isArray(d)) return;
        const map = {};
        d.forEach(t => {
          const p = parseFloat(t.price);
          if (Number.isFinite(p)) map[t.symbol] = p;
        });
        setPrices(map);
      } catch {
        // păstrează ultimele prețuri
      }
    };
    load();
    const iv = setInterval(load, 15000);
    return () => { alive = false; clearInterval(iv); };
  }, []);

  const rows = (Array.isArray(openTrades) ? openTrades : []).map(t => {
    const entry = num(t.entry_price);
    const cur = prices[t.symbol] || entry;
    const dir = (t.side || "BUY") === "SELL" ? -1 : 1;
    const pnlPct = entry > 0 ? ((cur - entry) / entry) * 100 * dir : 0;
    const pnlUsd = (cur - entry) * num(t.quantity) * dir;
    return { ...t, entry, cur, pnlPct, pnlUsd };
  });
  const totalUsd = rows.reduce((s, r) => s + r.pnlUsd, 0);

  return (
    <div className="bg-card border border-border rounded-xl p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">📊 Poziții Deschise ({rows.length})</h3>
        <Link to={createPageUrl("PaperTrading")} className="text-[10px] text-primary hover:underline shrink-0">
          Paper Trading →
        </Link>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground mt-2">Nicio poziție deschisă acum.</p>
      ) : (
        <>
          <div className="mt-2 divide-y divide-border/40">
            {rows.map(t => {
              const isAuto = String(t.notes || "").startsWith("Auto");
              const isSell = (t.side || "BUY") === "SELL";
              return (
                <button
                  key={t.id}
                  onClick={() => onSelectSymbol?.(t.symbol)}
                  className="w-full flex items-center gap-2 py-1.5 text-left hover:bg-accent/40 rounded px-1 -mx-1"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-xs font-semibold truncate">{t.symbol}</span>
                      <span className={`text-[9px] px-1 rounded font-mono ${isSell ? "bg-chart-red/15 text-chart-red" : "bg-chart-green/15 text-chart-green"}`}>
                        {t.side || "BUY"}
                      </span>
                      {isAuto && <span className="text-[9px] px-1 rounded bg-primary/10 text-primary font-mono">BOT</span>}
                    </div>
                    <p className="text-[10px] text-muted-foreground font-mono">
                      ${formatPrice(t.entry)} → ${formatPrice(t.cur)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-xs font-mono font-semibold ${t.pnlPct >= 0 ? "text-chart-green" : "text-chart-red"}`}>
                      {t.pnlPct >= 0 ? "+" : ""}{t.pnlPct.toFixed(2)}%
                    </p>
                    <p className={`text-[10px] font-mono ${t.pnlUsd >= 0 ? "text-chart-green" : "text-chart-red"}`}>
                      {t.pnlUsd >= 0 ? "+" : "-"}${Math.abs(t.pnlUsd).toFixed(2)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-border/40">
            <span className="text-[10px] text-muted-foreground font-mono">Nerealizat</span>
            <span className={`text-xs font-mono font-semibold ${totalUsd >= 0 ? "text-chart-green" : "text-chart-red"}`}>
              {totalUsd >= 0 ? "+" : "-"}${Math.abs(totalUsd).toFixed(2)}
            </span>
          </div>
        </>
      )}
    </div>
  );
}