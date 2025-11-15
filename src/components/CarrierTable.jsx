import { useEffect, useMemo, useState } from 'react';
import { getCarriers } from '../lib/supabase';

const FILTERS = [
  { id: 'all', label: 'All', predicate: () => true },
  { id: 'critical', label: 'Critical (70+)', predicate: (carrier) => carrier.risk_score >= 70 },
  { id: 'high', label: 'High (50-69)', predicate: (carrier) => carrier.risk_score >= 50 && carrier.risk_score < 70 },
  { id: 'medium', label: 'Medium (30-49)', predicate: (carrier) => carrier.risk_score >= 30 && carrier.risk_score < 50 },
  { id: 'low', label: 'Low (0-29)', predicate: (carrier) => carrier.risk_score >= 0 && carrier.risk_score < 30 },
];

function getRiskScoreClasses(score) {
  if (score >= 70) {
    return 'bg-red-100 text-red-700';
  }
  if (score >= 50) {
    return 'bg-orange-100 text-orange-700';
  }
  if (score >= 30) {
    return 'bg-yellow-100 text-yellow-700';
  }
  return 'bg-green-100 text-green-700';
}

function getAuthorityAgeMonths(authorityDate) {
  if (!authorityDate) return 'N/A';
  const start = new Date(authorityDate);
  if (Number.isNaN(start.getTime())) return 'N/A';
  const now = new Date();
  const years = now.getFullYear() - start.getFullYear();
  const months = now.getMonth() - start.getMonth();
  const totalMonths = years * 12 + months - (now.getDate() < start.getDate() ? 1 : 0);
  return Math.max(totalMonths, 0);
}

export default function CarrierTable() {
  const [carriers, setCarriers] = useState([]);
  const [activeFilter, setActiveFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;

    async function fetchCarriers() {
      try {
        setLoading(true);
        const data = await getCarriers();
        if (isMounted) {
          setCarriers(Array.isArray(data) ? data : []);
          setError(null);
        }
      } catch (err) {
        if (isMounted) {
          setError(err?.message ?? 'Failed to load carriers');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    fetchCarriers();

    return () => {
      isMounted = false;
    };
  }, []);

  const filteredCarriers = useMemo(() => {
    const filter = FILTERS.find((item) => item.id === activeFilter) ?? FILTERS[0];
    return carriers.filter(filter.predicate);
  }, [activeFilter, carriers]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((filter) => {
          const isActive = activeFilter === filter.id;
          return (
            <button
              key={filter.id}
              type="button"
              onClick={() => setActiveFilter(filter.id)}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
                isActive
                  ? 'border-blue-500 bg-blue-500 text-white'
                  : 'border-gray-300 bg-white text-gray-700 hover:border-blue-300 hover:text-blue-600'
              }`}
            >
              {filter.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-200 border-t-blue-500" aria-label="Loading carriers" />
        </div>
      ) : error ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      ) : filteredCarriers.length === 0 ? (
        <div className="rounded-md border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">
          No carriers match the selected filter.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-gray-200 shadow-sm">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th scope="col" className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Company Name
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  MC Number
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Authority Age (months)
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Risk Score
                </th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {filteredCarriers.map((carrier) => (
                <tr key={carrier.id ?? carrier.mc_number}>
                  <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900">
                    {carrier.company_name ?? 'N/A'}
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                    {carrier.mc_number ?? 'N/A'}
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                    {getAuthorityAgeMonths(carrier.authority_date)}
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm">
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${getRiskScoreClasses(
                        carrier.risk_score ?? 0,
                      )}`}
                    >
                      {carrier.risk_score ?? 'N/A'}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                    {carrier.status ?? 'N/A'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

