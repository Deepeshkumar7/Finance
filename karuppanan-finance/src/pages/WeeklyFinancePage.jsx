import React, { useState } from 'react';
import { Calendar, Users, Plus, Search, X, ArrowUpDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ClientCard from '../components/ClientCard';
import { AnimatedNumber, ProgressRing, SpotlightCard } from '../components/LiveEffects';
import { DAYS } from '../lib/config';
import { formatMoney, loanTotals } from '../lib/format';

const TODAY_DAY = DAYS[new Date().getDay()];

export default function WeeklyFinancePage({ activeDay, onSelectDay, weeklyClients, businessName, onAdd, onShowQr, onNotify }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // all | pending | paid
  const [sortBy, setSortBy] = useState('pending'); // pending | name | due_desc

  const todayDayName = TODAY_DAY;

  const weekly = DAYS.map((d) => {
    const dayClients = weeklyClients.filter((c) => c.day === d);
    const totals = dayClients.reduce(
      (acc, c) => {
        const { total, paid, remaining } = loanTotals(c);
        acc.portfolio += total;
        acc.collected += paid;
        acc.due += remaining;
        return acc;
      },
      { portfolio: 0, collected: 0, due: 0 }
    );
    const pct = totals.portfolio > 0 ? Math.min(100, Math.round((totals.collected / totals.portfolio) * 100)) : 0;
    return { day: d, count: dayClients.length, pct, ...totals };
  });

  const totalsAll = weekly.reduce(
    (acc, w) => {
      acc.portfolio += w.portfolio;
      acc.collected += w.collected;
      acc.due += w.due;
      return acc;
    },
    { portfolio: 0, collected: 0, due: 0 }
  );

  const overallPct = totalsAll.portfolio > 0 ? Math.min(100, Math.round((totalsAll.collected / totalsAll.portfolio) * 100)) : 0;

  const dayClients = weeklyClients.filter((c) => c.day === activeDay);
  const q = search.trim().toLowerCase();
  const searched = dayClients.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      (c.village || '').toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q)
  );
  const filtered = searched
    .filter((c) => {
      const { isPaid } = loanTotals(c);
      if (filter === 'pending') return !isPaid;
      if (filter === 'paid') return isPaid;
      return true;
    })
    .sort((a, b) => {
      const ta = loanTotals(a);
      const tb = loanTotals(b);
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'due_desc') return tb.remaining - ta.remaining;
      if (ta.isPaid !== tb.isPaid) return ta.isPaid ? 1 : -1;
      return tb.remaining - ta.remaining;
    });

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-5xl mx-auto">
      <SpotlightCard className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white p-5 sm:p-6 rounded-3xl shadow-xl shadow-slate-900/20 border border-white/10 space-y-5">
        <div className="animate-soft-float absolute -top-12 -right-12 w-48 h-48 rounded-full bg-emerald-500/20 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex justify-between items-center gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
              <Calendar size={13} /> {t('weekly_finance_title')}
            </p>
            <h2 className="text-xl font-extrabold text-white">{t('weekly_portfolio')}</h2>
            <p className="text-xs text-slate-300">
              <strong className="text-white tabular-nums">
                <AnimatedNumber value={totalsAll.portfolio} format={formatMoney} />
              </strong>{' '}
              · {weeklyClients.length} {t('active_customers')}
            </p>
          </div>
          <ProgressRing percent={overallPct} size={80} strokeWidth={7} />
        </div>

        <div className="relative z-10 grid grid-cols-2 gap-3">
          <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
            <p className="text-[10px] font-bold text-emerald-300 uppercase">{t('total_collected')}</p>
            <p className="text-xl font-black text-white tabular-nums mt-0.5">
              <AnimatedNumber value={totalsAll.collected} format={formatMoney} />
            </p>
          </div>
          <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
            <p className="text-[10px] font-bold text-rose-300 uppercase">{t('total_pending')}</p>
            <p className="text-xl font-black text-rose-200 tabular-nums mt-0.5">
              <AnimatedNumber value={totalsAll.due} format={formatMoney} />
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="relative z-10 w-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white py-3 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-[0.99] transition-all"
        >
          <Plus size={17} /> {t('add_weekly_customer')}
        </button>
      </SpotlightCard>

      {/* Clean 7-Day Interactive Schedule Grid */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl shadow-sm border border-slate-200/80 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">{t('weekly_schedule')}</h3>
          <span className="text-xs font-bold text-slate-500 tabular-nums">
            {t('total_due')}: <strong className="text-rose-600">{formatMoney(totalsAll.due)}</strong>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {weekly.map((w) => {
            const active = w.day === activeDay;
            const isToday = w.day === todayDayName;
            return (
              <button
                key={w.day}
                type="button"
                onClick={() => onSelectDay(w.day)}
                className={`p-3 rounded-2xl border text-left transition-all ${
                  active
                    ? 'bg-slate-900 border-slate-900 text-white shadow-md'
                    : 'bg-slate-50 border-slate-200/80 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <span className="text-xs font-extrabold flex items-center gap-1 truncate">
                    {isToday && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />}
                    {t(`days.${w.day}`)}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                      active ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {w.count}
                  </span>
                </div>

                <p className={`text-xs font-black tabular-nums ${active ? 'text-rose-300' : w.due > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {w.due > 0 ? formatMoney(w.due) : t('settled')}
                </p>

                <div className={`mt-2 h-1.5 rounded-full overflow-hidden ${active ? 'bg-white/15' : 'bg-slate-200'}`}>
                  <div className="h-full bg-emerald-400 rounded-full transition-all duration-300" style={{ width: `${w.pct}%` }} />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Customer List */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h3 className="text-base font-extrabold text-slate-900">
            {t(`days.${activeDay}`)} <span className="text-slate-400 font-bold text-sm">({dayClients.length})</span>
          </h3>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              ['all', t('all')],
              ['pending', t('pending')],
              ['paid', t('paid')]
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  filter === id
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}

            <div className="relative flex items-center">
              <ArrowUpDown size={12} className="text-slate-400 absolute left-2 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="pl-6 pr-2 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600 outline-none focus:border-emerald-500"
              >
                <option value="pending">{t('sort_pending')}</option>
                <option value="name">{t('sort_name')}</option>
                <option value="due_desc">{t('sort_due_desc')}</option>
              </select>
            </div>
          </div>
        </div>

        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input
            type="search"
            placeholder={t('search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-9 py-2.5 bg-white border border-slate-200 rounded-2xl text-sm font-medium focus:outline-none focus:border-emerald-500 shadow-sm"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label={t('clear_search')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-10 px-4 bg-white rounded-3xl border border-dashed border-slate-300">
            <div className="bg-slate-50 w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-3 text-slate-400">
              <Users size={22} />
            </div>
            <h3 className="text-sm font-extrabold text-slate-800">
              {dayClients.length === 0 ? t('no_customers_day', { day: t(`days.${activeDay}`) }) : t('no_matching_customers')}
            </h3>
            {dayClients.length === 0 && (
              <button
                type="button"
                onClick={onAdd}
                className="mt-3 inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold"
              >
                <Plus size={15} /> {t('add_weekly_customer')}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
            {filtered.map((client, idx) => (
              <div key={client.id} className="animate-card-in" style={{ animationDelay: `${Math.min(idx * 35, 240)}ms` }}>
                <ClientCard client={client} businessName={businessName} onShowQr={onShowQr} onNotify={onNotify} />
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onAdd}
        aria-label={t('add_weekly_customer')}
        className="md:hidden fixed bottom-20 right-5 bg-emerald-600 hover:bg-emerald-700 text-white w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-600/30 active:scale-95 transition-all z-20"
      >
        <Plus size={24} />
      </button>
    </div>
  );
}
