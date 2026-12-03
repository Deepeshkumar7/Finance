import React, { useState } from 'react';
import {
  WifiOff,
  Users,
  MapPin,
  ArrowRight,
  Plus,
  TrendingUp,
  Zap,
  Calendar,
  BarChart3
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AnimatedNumber, ProgressRing, SparklineWave, SpotlightCard } from '../components/LiveEffects';
import { DAYS } from '../lib/config';
import { formatDate, formatMoney, loanTotals, todayStr } from '../lib/format';
import { addPayment } from '../lib/store';

const TODAY_DAY = DAYS[new Date().getDay()];
const TODAY_YMD = todayStr();

function summarizeGroup(list) {
  return list.reduce(
    (acc, c) => {
      const { total, paid, remaining, isPaid } = loanTotals(c);
      acc.portfolio += total;
      acc.collected += paid;
      acc.pending += remaining;
      if (isPaid) acc.settled += 1;
      else acc.open += 1;
      return acc;
    },
    { portfolio: 0, collected: 0, pending: 0, settled: 0, open: 0 }
  );
}

export default function DashboardPage({
  routeClients,
  weeklyClients,
  allClients,
  isOnline,
  onNavigate,
  onAdd,
  onNotify
}) {
  const { t, i18n } = useTranslation();
  const [quickAmounts, setQuickAmounts] = useState({});

  const presentDayClients = weeklyClients.filter((c) => c.day === TODAY_DAY);
  const dayStats = summarizeGroup(presentDayClients);
  const dayPct = dayStats.portfolio > 0 ? Math.min(100, Math.round((dayStats.collected / dayStats.portfolio) * 100)) : 0;

  const routeStats = summarizeGroup(routeClients);
  const routePct = routeStats.portfolio > 0 ? Math.min(100, Math.round((routeStats.collected / routeStats.portfolio) * 100)) : 0;

  const weeklyCurve = DAYS.map((d) =>
    weeklyClients.filter((c) => c.day === d).reduce((sum, c) => sum + loanTotals(c).paid, 0)
  );

  const todaysCollection = allClients.reduce((sum, c) => sum + loanTotals(c).paidToday, 0);

  const pendingQuick = presentDayClients
    .map((c) => ({ client: c, ...loanTotals(c) }))
    .filter((item) => !item.isPaid)
    .sort((a, b) => b.remaining - a.remaining)
    .slice(0, 4);

  const handleQuickCollect = async (client, remaining, rawAmount) => {
    const amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > remaining) return;
    await addPayment(client, amount, 'cash');
    setQuickAmounts((prev) => ({ ...prev, [client.id]: '' }));
    const settledNow = amount >= remaining;
    onNotify?.(
      settledNow
        ? t('toast_settled', { name: client.name })
        : t('toast_collected', { amount: formatMoney(amount), name: client.name }),
      { burst: true, amount }
    );
  };

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-5xl mx-auto">
      {!isOnline && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold p-3.5 rounded-2xl flex items-center gap-2.5">
          <WifiOff size={16} className="shrink-0" /> {t('offline_banner')}
        </div>
      )}

      {/* Present Day Executive Hero Card ONLY */}
      <SpotlightCard className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white p-5 sm:p-6 rounded-3xl shadow-xl shadow-slate-900/20 border border-white/10 space-y-5">
        <div className="animate-soft-float absolute -top-12 -right-12 w-48 h-48 rounded-full bg-emerald-500/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex justify-between items-start gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/10 text-[11px] font-bold text-emerald-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {t(`days.${TODAY_DAY}`)} · {formatDate(TODAY_YMD, i18n.language)}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-300">
                <Users size={12} className="text-emerald-400" /> {presentDayClients.length} {t('active_customers')}
              </span>
              {todaysCollection > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-[10px] font-extrabold text-emerald-200 tabular-nums">
                  +{formatMoney(todaysCollection)} {t('live_badge')}
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              {t(`days.${TODAY_DAY}`)} · {t('route_summary')}
            </h2>
            <p className="text-xs text-slate-300/80 font-medium">
              {t('total_portfolio')}:{' '}
              <strong className="text-white tabular-nums">
                <AnimatedNumber value={dayStats.portfolio} format={formatMoney} />
              </strong>
            </p>
          </div>
          <ProgressRing percent={dayPct} size={82} strokeWidth={7} />
        </div>

        <div className="relative z-10 grid grid-cols-2 gap-3">
          <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/10">
            <p className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider mb-1">{t('total_collected')}</p>
            <p className="text-2xl font-black text-white tabular-nums">
              <AnimatedNumber value={dayStats.collected} format={formatMoney} />
            </p>
          </div>
          <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/10">
            <p className="text-[11px] font-bold text-rose-300 uppercase tracking-wider mb-1">{t('total_pending')}</p>
            <p className="text-2xl font-black text-rose-200 tabular-nums">
              <AnimatedNumber value={dayStats.pending} format={formatMoney} />
            </p>
          </div>
        </div>

        <div className="relative z-10 space-y-2">
          <SparklineWave values={weeklyCurve} />
          <div className="flex justify-between items-center text-[11px] font-bold text-slate-300">
            <span className="flex items-center gap-1.5">
              <TrendingUp size={13} className="text-emerald-400" /> {t('collection_progress')}
            </span>
            <span>
              {t('settled_count', { count: dayStats.settled })} · {t('pending_count', { count: dayStats.open })}
            </span>
          </div>
          <div className="h-2 bg-white/10 rounded-full overflow-hidden relative">
            <div
              className="h-full bg-gradient-to-r from-emerald-400 to-teal-300 rounded-full transition-all duration-500 shadow-[0_0_12px_rgba(52,211,153,0.55)] relative overflow-hidden"
              style={{ width: `${dayPct}%` }}
            >
              {dayPct > 0 && (
                <span className="animate-shimmer absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
              )}
            </div>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={() => onNavigate('weekly')}
            className="w-full bg-white hover:bg-slate-100 text-slate-900 px-4 py-3.5 rounded-2xl font-extrabold flex justify-between items-center shadow-lg active:scale-[0.98] transition-all text-sm"
          >
            <span className="flex items-center gap-2.5">
              <Calendar size={18} className="text-emerald-600" /> {t('open_weekly')}
            </span>
            <ArrowRight size={17} className="text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => onAdd('weekly')}
            className="w-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white px-4 py-3.5 rounded-2xl font-extrabold flex justify-center items-center gap-2 shadow-lg shadow-emerald-500/25 active:scale-[0.98] transition-all text-sm"
          >
            <Plus size={18} /> {t('add_weekly_customer')}
          </button>
        </div>
      </SpotlightCard>

      {/* Separate Route Collection Card & Reports Shortcut */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700">
                <MapPin size={16} />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">{t('route_collection_title')}</h3>
                <p className="text-[11px] font-semibold text-slate-400">
                  {routeClients.length} {t('active_customers')} · {routePct}%
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onAdd('route')}
              aria-label={t('add_route_customer')}
              className="p-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
            >
              <Plus size={15} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-center bg-slate-50 rounded-2xl p-2.5 border border-slate-100">
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase">{t('paid')}</p>
              <p className="text-xs font-black text-emerald-600 tabular-nums">{formatMoney(routeStats.collected)}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase">{t('due')}</p>
              <p className="text-xs font-black text-rose-600 tabular-nums">{formatMoney(routeStats.pending)}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('route')}
            className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            {t('open_route')} <ArrowRight size={14} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-sm hover:border-slate-300 flex flex-col justify-between gap-3 text-left transition-all active:scale-[0.99]"
        >
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-violet-50 text-violet-700">
                <BarChart3 size={17} />
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">{t('reports_title')}</h3>
            </div>
            <ArrowRight size={16} className="text-slate-400" />
          </div>
          <div className="grid grid-cols-2 gap-2 w-full bg-slate-50 rounded-2xl p-2.5 border border-slate-100 text-[11px] font-bold text-slate-600">
            <span>{t('one_week_report')}</span>
            <span>{t('one_month_report')}</span>
          </div>
          <span className="text-xs font-bold text-emerald-700">{t('share_statement')} →</span>
        </button>
      </div>

      {pendingQuick.length > 0 && (
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-200/80 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Zap size={16} className="text-amber-500" /> {t('quick_collect_title')}
            </h3>
            <span className="text-[11px] font-bold text-slate-400">{t(`days.${TODAY_DAY}`)}</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {pendingQuick.map(({ client, remaining, installmentAmount }) => {
              const draft = quickAmounts[client.id] ?? '';
              const draftNum = Number(draft);
              const validDraft = Number.isFinite(draftNum) && draftNum > 0 && draftNum <= remaining;
              const quickEmi = Math.min(remaining, installmentAmount || remaining);
              return (
                <div
                  key={client.id}
                  className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-slate-900 truncate">{client.name}</p>
                    <p className="text-xs font-semibold text-rose-600 tabular-nums">
                      {t('due')}: {formatMoney(remaining)}
                      {client.village ? <span className="text-slate-400 font-medium"> · {client.village}</span> : null}
                    </p>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleQuickCollect(client, remaining, draft);
                    }}
                    className="flex flex-wrap items-center gap-1.5 shrink-0"
                  >
                    <input
                      type="number"
                      min="1"
                      max={remaining}
                      step="any"
                      inputMode="decimal"
                      value={draft}
                      onChange={(e) => setQuickAmounts((prev) => ({ ...prev, [client.id]: e.target.value }))}
                      placeholder="₹"
                      className="w-20 px-2.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                    />
                    <button
                      type="submit"
                      disabled={!validDraft}
                      className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-colors"
                    >
                      {t('collect')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickCollect(client, remaining, quickEmi)}
                      className="px-2.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
                    >
                      {quickEmi < remaining ? t('pay_installment', { amount: formatMoney(quickEmi) }) : t('full_due')}
                    </button>
                  </form>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
