import React, { useState } from 'react';
import { BarChart3, Share2, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AnimatedNumber, SpotlightCard } from '../components/LiveEffects';
import {
  formatDate,
  formatMoney,
  formatShortDate,
  getPeriodRanges,
  isInRange,
  parseRecordDate
} from '../lib/format';

function summarizePeriod(clients, range) {
  let collected = 0;
  let cashCol = 0;
  let upiCol = 0;
  const payments = [];

  let given = 0;
  const loans = [];

  for (const c of clients) {
    if (isInRange(c.startDate, range)) {
      const principal = Number(c.principal) || 0;
      given += principal;
      loans.push({
        id: c.id,
        name: c.name,
        collectionType: c.collectionType === 'route' ? 'route' : 'weekly',
        day: c.day,
        date: c.startDate,
        amount: principal,
        village: c.village || ''
      });
    }
    for (const p of c.paymentHistory || []) {
      if (isInRange(p.date, range)) {
        const amt = Number(p.amount) || 0;
        collected += amt;
        if (p.mode === 'upi') upiCol += amt;
        else cashCol += amt;
        payments.push({
          id: p.id || `${c.id}-${p.date}-${amt}`,
          name: c.name,
          collectionType: c.collectionType === 'route' ? 'route' : 'weekly',
          date: p.date,
          amount: amt,
          mode: p.mode || 'cash'
        });
      }
    }
  }

  const byDateDesc = (a, b) => (parseRecordDate(b.date)?.getTime() || 0) - (parseRecordDate(a.date)?.getTime() || 0);
  payments.sort(byDateDesc);
  loans.sort(byDateDesc);

  return { collected, cashCol, upiCol, payments, given, loans, net: collected - given };
}

export default function ReportsPage({ businessName, allClients }) {
  const { t, i18n } = useTranslation();
  const [scope, setScope] = useState('all'); // all | route | weekly
  const [periodMode, setPeriodMode] = useState('rolling'); // rolling | calendar
  const [activeWindow, setActiveWindow] = useState('week'); // week | month
  const [activeType, setActiveType] = useState('collections'); // collections | given

  const scopedClients = allClients.filter((c) => {
    if (scope === 'route') return c.collectionType === 'route';
    if (scope === 'weekly') return c.collectionType !== 'route';
    return true;
  });

  const ranges = getPeriodRanges(periodMode);
  const week = summarizePeriod(scopedClients, ranges.week);
  const month = summarizePeriod(scopedClients, ranges.month);

  const weekRangeLabel = `${formatShortDate(ranges.week.start, i18n.language)} – ${formatShortDate(ranges.week.end, i18n.language)}`;
  const monthRangeLabel = `${formatShortDate(ranges.month.start, i18n.language)} – ${formatShortDate(ranges.month.end, i18n.language)}`;

  const selected = activeWindow === 'week' ? week : month;
  const list = activeType === 'collections' ? selected.payments : selected.loans;

  const shareStatement = async () => {
    const text = t('statement_text', {
      business: businessName,
      weekRange: weekRangeLabel,
      weekCol: formatMoney(week.collected),
      weekGiven: formatMoney(week.given),
      monthRange: monthRangeLabel,
      monthCol: formatMoney(month.collected),
      monthGiven: formatMoney(month.given)
    });
    if (navigator.share) {
      try {
        await navigator.share({ title: t('reports_title'), text });
        return;
      } catch {
        // fallback to WhatsApp
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const renderPeriodCard = (key, title, rangeLabel, colLabel, givenLabel, data) => {
    const selectedCard = activeWindow === key;
    const totalBar = Math.max(1, data.collected + data.given);
    const colPct = Math.round((data.collected / totalBar) * 100);
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => setActiveWindow(key)}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setActiveWindow(key))}
        className="cursor-pointer"
      >
        <SpotlightCard
          className={`p-5 rounded-3xl transition-all border ${
            selectedCard
              ? 'bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white border-emerald-400/50 shadow-xl shadow-slate-900/20'
              : 'bg-white text-slate-900 border-slate-200/80 shadow-sm hover:border-slate-300'
          }`}
        >
          <div className="relative z-10 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-xs font-extrabold uppercase tracking-wider ${
                  selectedCard ? 'text-emerald-300' : 'text-emerald-700'
                }`}
              >
                {title}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                  selectedCard ? 'bg-white/10 text-slate-200' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {rangeLabel}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div
                className={`p-3 rounded-2xl border ${
                  selectedCard ? 'bg-white/10 border-white/10' : 'bg-emerald-50/80 border-emerald-100'
                }`}
              >
                <p className={`text-[10px] font-bold uppercase ${selectedCard ? 'text-emerald-300' : 'text-emerald-700'}`}>
                  {colLabel}
                </p>
                <p className={`text-lg sm:text-xl font-black tabular-nums mt-0.5 ${selectedCard ? 'text-white' : 'text-emerald-900'}`}>
                  <AnimatedNumber value={data.collected} format={formatMoney} />
                </p>
                <p className={`text-[10px] font-semibold mt-1 ${selectedCard ? 'text-slate-300' : 'text-emerald-700/80'}`}>
                  {t('payments_count', { count: data.payments.length })}
                </p>
              </div>

              <div
                className={`p-3 rounded-2xl border ${
                  selectedCard ? 'bg-white/10 border-white/10' : 'bg-amber-50/80 border-amber-100'
                }`}
              >
                <p className={`text-[10px] font-bold uppercase ${selectedCard ? 'text-amber-300' : 'text-amber-700'}`}>
                  {givenLabel}
                </p>
                <p className={`text-lg sm:text-xl font-black tabular-nums mt-0.5 ${selectedCard ? 'text-amber-100' : 'text-amber-900'}`}>
                  <AnimatedNumber value={data.given} format={formatMoney} />
                </p>
                <p className={`text-[10px] font-semibold mt-1 ${selectedCard ? 'text-slate-300' : 'text-amber-700/80'}`}>
                  {t('loans_count', { count: data.loans.length })}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="h-2 rounded-full overflow-hidden flex bg-amber-400/30">
                <div className="bg-emerald-400 transition-all duration-500" style={{ width: `${colPct}%` }} />
              </div>
              <div className="flex justify-between items-center text-[11px] font-bold">
                <span className={selectedCard ? 'text-slate-300' : 'text-slate-500'}>{t('net_flow')}</span>
                <span
                  className={`tabular-nums ${
                    data.net >= 0
                      ? selectedCard
                        ? 'text-emerald-300'
                        : 'text-emerald-700'
                      : selectedCard
                        ? 'text-rose-300'
                        : 'text-rose-600'
                  }`}
                >
                  {data.net >= 0 ? '+' : ''}
                  {formatMoney(data.net)}
                </span>
              </div>
            </div>
          </div>
        </SpotlightCard>
      </div>
    );
  };

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-5xl mx-auto">
      <div className="bg-white p-4 sm:p-5 rounded-3xl shadow-sm border border-slate-200/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <BarChart3 size={18} className="text-emerald-600" /> {t('reports_title')}
          </h2>

          <button
            type="button"
            onClick={shareStatement}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <Share2 size={14} className="text-emerald-400" /> {t('share_statement')}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex bg-slate-100 p-1 rounded-xl">
            {[
              ['all', t('all')],
              ['route', t('nav_route')],
              ['weekly', t('nav_weekly')]
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setScope(id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  scope === id ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex bg-slate-100 p-1 rounded-xl">
            {[
              ['rolling', t('period_rolling')],
              ['calendar', t('period_calendar')]
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPeriodMode(id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  periodMode === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {renderPeriodCard('week', t('one_week_report'), weekRangeLabel, t('week_collection'), t('week_money_given'), week)}
        {renderPeriodCard('month', t('one_month_report'), monthRangeLabel, t('month_collection'), t('month_money_given'), month)}
      </div>

      <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-200/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {[
              ['collections', `${t('collections_list')} (${selected.payments.length})`],
              ['given', `${t('money_given_list')} (${selected.loans.length})`]
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveType(id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  activeType === id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="text-xs font-bold text-slate-400">
            {activeWindow === 'week' ? t('one_week_report') : t('one_month_report')}
          </span>
        </div>

        {list.length === 0 ? (
          <p className="text-center text-xs font-semibold text-slate-400 py-6">{t('no_records_period')}</p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
            {list.map((item) => (
              <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      activeType === 'collections' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {activeType === 'collections' ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-extrabold text-slate-900 truncate">{item.name}</p>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                          item.collectionType === 'route' ? 'bg-emerald-100 text-emerald-700' : 'bg-indigo-100 text-indigo-700'
                        }`}
                      >
                        {item.collectionType === 'route' ? t('nav_route') : t('nav_weekly')}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-slate-400">
                      {formatDate(item.date, i18n.language)}
                      {item.mode ? ` · ${item.mode === 'upi' ? t('payment_mode_upi') : t('payment_mode_cash')}` : ''}
                      {item.collectionType === 'weekly' && item.day && t(`days_short.${item.day}`) !== `days_short.${item.day}`
                        ? ` · ${t(`days_short.${item.day}`)}`
                        : ''}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-sm font-black tabular-nums shrink-0 ${
                    activeType === 'collections' ? 'text-emerald-600' : 'text-amber-700'
                  }`}
                >
                  {activeType === 'collections' ? '+' : ''}
                  {formatMoney(item.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
