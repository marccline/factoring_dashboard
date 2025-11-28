import React from 'react';
import { CheckCircle, AlertCircle } from 'lucide-react';

export default function InsuranceStatusPanel({ carrier, policies }) {
  if (!carrier) {
    return (
      <div className="bg-white rounded-lg shadow-lg p-6">
        <p className="text-slate-600">No carrier data available</p>
      </div>
    );
  }

  // Filter for active BIPD policies (not cancelled or replaced)
  const activeBIPDPolicies = policies?.filter(p => 
    p.insurance_type && p.insurance_type.includes('BIPD') && 
    p.policy_status !== 'Cancelled' && 
    p.policy_status !== 'Replaced'
  ) || [];

  // Filter for active Cargo policies
  const activeCargoPolicy = policies?.find(p => 
    p.insurance_type === 'CARGO' && 
    p.policy_status !== 'Cancelled' && 
    p.policy_status !== 'Replaced'
  );

  // Get highest BIPD coverage amount from active policies
  const maxBIPDCoverage = activeBIPDPolicies.length > 0 
    ? Math.max(...activeBIPDPolicies.map(p => parseInt(p.bipd_maximum_dollar_limit) || 0))
    : 0;

  // Check compliance
  const hasBIPD = maxBIPDCoverage > 0;
  const bipd_required = carrier.bipd_required || 750; // Default requirement
  const bipd_shortfall = Math.max(0, bipd_required - maxBIPDCoverage);
  const hasCargo = !!activeCargoPolicy;
  
  return (
    <div className="bg-white rounded-lg shadow-lg p-6">
      <h2 className="text-2xl font-bold text-slate-900 mb-6">Insurance Status</h2>
      
      {/* Insurance Coverage Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* BI&PD Coverage */}
        <div className="border border-slate-200 rounded-lg p-4">
          <div className="flex items-start justify-between mb-3">
            <div>
              <p className="text-sm text-slate-600 font-semibold mb-1">Bodily Injury & Property Damage (BI&PD)</p>
              <p className="text-3xl font-bold text-slate-900">
                ${maxBIPDCoverage}k
              </p>
            </div>
            {hasBIPD ? (
              <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-6 h-6 text-red-600 flex-shrink-0" />
            )}
          </div>
          
          <div className="text-sm space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-600">Required:</span>
              <span className="font-semibold">${bipd_required}k</span>
            </div>
            {bipd_shortfall > 0 && (
              <div className="flex justify-between text-red-700">
                <span>Shortfall:</span>
                <span className="font-semibold">${bipd_shortfall}k</span>
              </div>
            )}
            <div className="flex justify-between text-slate-700 pt-2 border-t border-slate-200">
              <span>Active Policies:</span>
              <span className="font-semibold">{activeBIPDPolicies.length}</span>
            </div>
          </div>
          
          <div className="mt-4 pt-4 border-t border-slate-200">
            {hasBIPD && maxBIPDCoverage >= bipd_required ? (
              <div className="flex items-center gap-2 text-green-700">
                <span className="text-lg">✓</span>
                <span className="font-semibold">Compliant</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-red-700">
                <span className="text-lg">✗</span>
                <span className="font-semibold">Non-Compliant</span>
              </div>
            )}
          </div>
        </div>

        {/* Cargo Coverage */}
        <div className="border border-slate-200 rounded-lg p-4">
          <div className="flex items-start justify-between mb-3">
            <div>
              <p className="text-sm text-slate-600 font-semibold mb-1">Cargo Insurance</p>
              <p className="text-3xl font-bold text-slate-900">
                {hasCargo ? '✓ On File' : '✗ Not on File'}
              </p>
            </div>
            {hasCargo ? (
              <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-6 h-6 text-orange-600 flex-shrink-0" />
            )}
          </div>
          
          <div className="text-sm space-y-2">
            {hasCargo && activeCargoPolicy && (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-600">Coverage:</span>
                  <span className="font-semibold">${activeCargoPolicy.bipd_maximum_dollar_limit || 0}k</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Provider:</span>
                  <span className="font-semibold text-right">{activeCargoPolicy.insurance_company_name}</span>
                </div>
              </>
            )}
          </div>
          
          <div className="mt-4 pt-4 border-t border-slate-200">
            {hasCargo ? (
              <div className="flex items-center gap-2 text-green-700">
                <span className="text-lg">✓</span>
                <span className="font-semibold">Active</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-orange-700">
                <span className="text-lg">⚠</span>
                <span className="font-semibold">Not on File</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Active BI&PD Policies List */}
      {activeBIPDPolicies.length > 0 ? (
        <div className="mb-6">
          <h3 className="font-bold text-lg mb-3 text-slate-900">Active BI&PD Policies ({activeBIPDPolicies.length})</h3>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {activeBIPDPolicies.map((policy) => (
              <div 
                key={policy.policy_number} 
                className="flex items-start justify-between bg-slate-50 p-4 rounded-lg border border-slate-200"
              >
                <div className="flex-1">
                  <p className="font-semibold text-slate-900">
                    {policy.insurance_company_name || 'Unknown Insurer'}
                  </p>
                  <div className="text-xs text-slate-600 mt-2 space-y-1">
                    <p>Policy: {policy.policy_number}</p>
                    {policy.effective_date && (
                      <p>Effective: {new Date(policy.effective_date).toLocaleDateString()}</p>
                    )}
                    {policy.expiration_date && (
                      <p>Expires: {new Date(policy.expiration_date).toLocaleDateString()}</p>
                    )}
                  </div>
                </div>
                <div className="text-right ml-4 flex-shrink-0">
                  <p className="font-bold text-slate-900">${policy.bipd_maximum_dollar_limit}k</p>
                  <p className="text-xs text-slate-600 mt-1">
                    {policy.bipd_class === 'P' ? 'Primary' : policy.bipd_class === 'E' ? 'Excess' : 'Secondary'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
          <p className="text-red-800 font-semibold">⚠️ No active BI&PD insurance policies on file</p>
        </div>
      )}

      {/* Cargo Policy Info */}
      {activeCargoPolicy && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <h4 className="font-bold text-green-900 mb-2">Active Cargo Policy</h4>
          <div className="text-sm text-green-800 space-y-1">
            <p><span className="font-semibold">{activeCargoPolicy.insurance_company_name}</span></p>
            <p>Policy: {activeCargoPolicy.policy_number}</p>
            <p>Effective: {new Date(activeCargoPolicy.effective_date).toLocaleDateString()} - {new Date(activeCargoPolicy.expiration_date).toLocaleDateString()}</p>
          </div>
        </div>
      )}
    </div>
  );
}