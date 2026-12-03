import React, { useState } from 'react';
import { Users, MapPin, Search, Plus, X, ArrowUpDown, ChevronsUpDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ClientCard from '../components/ClientCard';
import { AnimatedNumber, ProgressRing, SpotlightCard } from '../components/LiveEffects';
import { formatMoney, loanTotals } from '../lib/format';

export default function RouteFinancePage({ clients, businessName, search, onSearch, onAdd, onShowQr, onNotify }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState('all'); // all | pending | paid | today
  const [area, setArea] = useState('');
  const [sortBy, setSortBy] = useState('pending'); // pending | name | due_desc | due_asc
  const [expandedIds, setExpandedIds] = useState(() => new Set());

  const routeTotals = clients.reduce(
    (acc, c) => {
      const { total, paid, remaining } = loanTotals(c);
      acc.portfolio += total;
      acc.collected += paid;
      acc.pending += remaining;
      return acc;
    },
    { portfolio: 0, collected: 0, pending: 0 }
  );
  const routePct = routeTotals.portfolio > 0 ? Math.min(100, Math.round((routeTotals.collected / routeTotals.portfolio) * 100)) : 0;

  const areas = Array.from(new Set(clients.map((c) => (c.village || '').trim()).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b)
  );
  const activeArea = areas.includes(area) ? area : '';

  const q = search.trim().toLowerCase();
  const searched = clients.filter(
    (c) =>
      (!activeArea || (c.village || '').trim() === activeArea) &&
      (c.name.toLowerCase().includes(q) ||
        (c.village || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q))
  );

  const counts = searched.reduce(
    (acc, c) => {
      const totals = loanTotals(c);
      if (totals.isPaid) acc.paid += 1;
      else acc.pending += 1;
      if (totals.paidToday > 0) acc.today += 1;
      return acc;
    },
    { all: searched.length, pending: 0, paid: 0, today: 0 }
  );

  const filtered = searched
    .filter((c) => {
      const totals = loanTotals(c);
      if (filter === 'pending') return !totals.isPaid;
      if (filter === 'paid') return totals.isPaid;
      if (filter === 'today') return totals.paidToday > 0;
      return true;
    })
    .sort((a, b) => {
      const ta = loanTotals(a);
      const tb = loanTotals(b);
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'due_desc') return tb.remaining - ta.remaining;
      if (sortBy === 'due_asc') return ta.remaining - tb.remaining;
      if (ta.isPaid !== tb.isPaid) return ta.isPaid ? 1 : -1;
      return tb.remaining - ta.remaining;
    });

  const remainingTotal = filtered.reduce((sum, c) => sum + loanTotals(c).remaining, 0);
  const allExpanded = filtered.length > 0 && filtered.every((c) => expandedIds.has(c.id));

  const toggleExpandAll = () => {
    setExpandedIds(allExpanded ? new Set() : new Set(filtered.map((c) => c.id)));
  };

  const toggleCard = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-5xl mx-auto">
      <SpotlightCard className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white p-5 sm:p-6 rounded-3xl shadow-xl shadow-slate-900/20 border border-white/10 space-y-4">
        <div className="animate-soft-float absolute -top-12 -right-12 w-48 h-48 rounded-full bg-emerald-500/20 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex justify-between items-center gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
              <MapPin size={13} /> {t('route_collection_title')}
            </p>
            <h2 className="text-xl font-extrabold text-white">{t('route_portfolio')}</h2>
            <p className="text-xs text-slate-300">
              <strong className="text-white tabular-nums">
                <AnimatedNumber value={routeTotals.portfolio} format={formatMoney} />
              </strong>{' '}
              · {clients.length} {t('active_customers')}
            </p>
          </div>
          <ProgressRing percent={routePct} size={76} strokeWidth={7} />
        </div>

        <div className="relative z-10 grid grid-cols-2 gap-3">
          <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
            <p className="text-[10px] font-bold text-emerald-300 uppercase">{t('total_collected')}</p>
            <p className="text-xl font-black text-white tabular-nums mt-0.5">
              <AnimatedNumber value={routeTotals.collected} format={formatMoney} />
            </p>
          </div>
          <div className="bg-white/10 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
            <p className="text-[10px] font-bold text-rose-300 uppercase">{t('total_pending')}</p>
            <p className="text-xl font-black text-rose-200 tabular-nums mt-0.5">
              <AnimatedNumber value={routeTotals.pending} format={formatMoney} />
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="relative z-10 w-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white py-3 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-[0.99] transition-all"
        >
          <Plus size={17} /> {t('add_route_customer')}
        </button>
      </SpotlightCard>

      <div className="space-y-2.5">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
          <input
            type="search"
            placeholder={t('search')}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            className="w-full pl-10 pr-10 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-medium focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 shadow-sm"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearch('')}
              aria-label={t('clear_search')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {areas.length > 0 && (
          <div className="flex overflow-x-auto no-scrollbar gap-1.5">
            <button
              type="button"
              onClick={() => setArea('')}
              className={`px-3 py-1 rounded-full whitespace-nowrap text-[11px] font-bold border transition-all ${
                !activeArea
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {t('all_areas')}
            </button>
            {areas.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setArea(activeArea === v ? '' : v)}
                className={`px-3 py-1 rounded-full whitespace-nowrap text-[11px] font-bold border transition-all flex items-center gap-1 ${
                  activeArea === v
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <MapPin size={11} /> {v}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              ['all', t('all'), counts.all],
              ['pending', t('pending'), counts.pending],
              ['paid', t('paid'), counts.paid],
              ['today', t('paid_today_filter'), counts.today]
            ].map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  filter === id
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {label} <span className="opacity-70 ml-0.5">({count})</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <div className="relative flex items-center">
              <ArrowUpDown size={13} className="text-slate-400 absolute left-2.5 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="pl-7 pr-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600 outline-none focus:border-emerald-500"
              >
                <option value="pending">{t('sort_pending')}</option>
                <option value="name">{t('sort_name')}</option>
                <option value="due_desc">{t('sort_due_desc')}</option>
                <option value="due_asc">{t('sort_due_asc')}</option>
              </select>
            </div>
            {filtered.length > 0 && (
              <button
                type="button"
                onClick={toggleExpandAll}
                aria-label="Toggle expand all"
                className={`p-1.5 border rounded-xl transition-colors ${
                  allExpanded
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                }`}
              >
                <ChevronsUpDown size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="flex justify-end text-xs font-bold text-slate-500 tabular-nums">
          {t('due')}: <strong className="text-rose-600 ml-1">{formatMoney(remainingTotal)}</strong>
        </div>
      </div>

      <div className="pb-8">
        {filtered.length === 0 ? (
          <div className="text-center py-12 px-4 bg-white rounded-3xl border border-dashed border-slate-300">
            <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-3 text-slate-400">
              <Users size={26} />
            </div>
            <h3 className="text-base font-extrabold text-slate-800">
              {clients.length === 0 ? t('no_route_customers') : t('no_matching_customers')}
            </h3>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              {clients.length === 0 ? t('add_first_customer_hint') : t('change_filter_hint')}
            </p>
            {clients.length === 0 && (
              <button
                type="button"
                onClick={onAdd}
                className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm transition-colors"
              >
                <Plus size={16} /> {t('add_route_customer')}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
            {filtered.map((client, idx) => (
              <div key={client.id} className="animate-card-in" style={{ animationDelay: `${Math.min(idx * 35, 240)}ms` }}>
                <ClientCard
                  client={client}
                  businessName={businessName}
                  isExpanded={expandedIds.has(client.id)}
                  onToggleExpand={toggleCard}
                  onShowQr={onShowQr}
                  onNotify={onNotify}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onAdd}
        aria-label={t('add_route_customer')}
        className="md:hidden fixed bottom-20 right-5 bg-emerald-600 hover:bg-emerald-700 text-white w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-600/30 active:scale-95 transition-all z-20"
      >
        <Plus size={24} />
      </button>
    </div>
  );
}
