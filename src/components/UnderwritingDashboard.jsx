import React, { useState, useEffect } from 'react';
import { searchCarrierByUsdot } from '../lib/supabase';
import { useCarrierProfile } from '../hooks/useCarrierProfile';
import { calculateRiskScore } from '../lib/riskScoring';
import InsuranceStatusPanel from '../components/Insurancestatuspanel';
import AnomalyDetector from '../components/AnomalyDetector';

function getRiskColor(rating) {
  switch (rating) {
    case 'CRITICAL':
      return 'bg-red-50 border-red-200 text-red-900';
    case 'HIGH':
      return 'bg-orange-50 border-orange-200 text-orange-900';
    case 'MEDIUM':
      return 'bg-yellow-50 border-yellow-200 text-yellow-900';
    case 'LOW':
      return 'bg-green-50 border-green-200 text-green-900';
    default:
      return 'bg-slate-50 border-slate-200 text-slate-900';
  }
}

function getRiskBadgeColor(rating) {
  switch (rating) {
    case 'CRITICAL':
      return 'bg-red-100 text-red-800';
    case 'HIGH':
      return 'bg-orange-100 text-orange-800';
    case 'MEDIUM':
      return 'bg-yellow-100 text-yellow-800';
    case 'LOW':
      return 'bg-green-100 text-green-800';
    default:
      return 'bg-slate-100 text-slate-800';
  }
}

export default function UnderwritingDashboard() {
  const [usdotNumber, setUsdotNumber] = useState('');
  const [searched, setSearched] = useState(false);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [riskScore, setRiskScore] = useState(null);
  const [riskLoading, setRiskLoading] = useState(false);
  const [riskError, setRiskError] = useState(null);
  
  // Fetch carrier profile when search is triggered
  useEffect(() => {
    const fetchCarrier = async () => {
      if (!searched) return;
      
      setLoading(true);
      setError(null);
      setProfile(null);
      
      try {
        const cleanedUsdot = usdotNumber.trim();
        console.log('Input USDOT:', cleanedUsdot);
        const carrierData = await searchCarrierByUsdot(cleanedUsdot);
        console.log('Carrier found:', carrierData);
        setProfile(carrierData);
      } catch (err) {
        console.error('Error fetching carrier:', err);
        console.error('Full error details:', err);
        setError(err.message || 'Carrier not found');
        setProfile(null);
      } finally {
        setLoading(false);
      }
    };
    
    fetchCarrier();
  }, [searched, usdotNumber]);
  
  // Calculate risk score when profile is loaded
  useEffect(() => {
    if (profile && profile.docket_number) {
      setRiskLoading(true);
      setRiskError(null);
      calculateRiskScore(profile.docket_number)
        .then(score => {
          setRiskScore(score);
          setRiskLoading(false);
        })
        .catch(err => {
          console.error('Error calculating risk score:', err);
          setRiskError(err.message);
          setRiskLoading(false);
        });
    }
  }, [profile]);
  
  const handleSearch = (e) => {
    e.preventDefault();
    if (usdotNumber.trim()) {
      setSearched(true);
      setRiskScore(null);
    }
  };
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-slate-900 mb-2">
            Transportation Risk Intelligence
          </h1>
          <p className="text-slate-600">
            Quick underwriting checks using real-time FMCSA public data
          </p>
        </div>
        
        {/* Search Form */}
        <div className="bg-white rounded-lg shadow-lg p-6 mb-8">
          <form onSubmit={handleSearch}>
            <div className="flex gap-3">
              <input
                type="text"
                placeholder="Enter USDOT Number (e.g., 4296283)"
                value={usdotNumber}
                onChange={(e) => setUsdotNumber(e.target.value)}
                className="flex-1 px-4 py-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-semibold"
              >
                Search
              </button>
            </div>
          </form>
        </div>
        
        {/* Results */}
        {loading && (
          <div className="flex justify-center items-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-blue-600"></div>
          </div>
        )}
        
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-800 mb-8">
            <p className="font-semibold">Error</p>
            <p>{error}</p>
          </div>
        )}
        
        {profile && !loading && (
          <div className="space-y-6">
            {/* Risk Score Card */}
            {riskLoading && (
              <div className="bg-white rounded-lg shadow-lg p-8 border-2 border-slate-200">
                <div className="flex justify-center items-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-blue-600"></div>
                </div>
              </div>
            )}
            
            {riskError && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-800">
                <p className="font-semibold">Risk Score Error</p>
                <p>{riskError}</p>
              </div>
            )}
            
            {riskScore && (
              <div className={`rounded-lg shadow-lg p-8 border-2 ${getRiskColor(riskScore.risk_rating)}`}>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold">Risk Assessment</h2>
                  <span className={`px-4 py-2 rounded-full font-bold text-lg ${getRiskBadgeColor(riskScore.risk_rating)}`}>
                    {riskScore.risk_rating}
                  </span>
                </div>
                
                {/* Score Breakdown */}
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
                  <div className="bg-white bg-opacity-50 rounded p-3">
                    <p className="text-sm font-semibold opacity-75">Authority Status</p>
                    <p className="text-2xl font-bold">{riskScore.authority_status_score}/25</p>
                  </div>
                  <div className="bg-white bg-opacity-50 rounded p-3">
                    <p className="text-sm font-semibold opacity-75">Violations Trend</p>
                    <p className="text-2xl font-bold">{riskScore.violations_trend_score}/20</p>
                  </div>
                  <div className="bg-white bg-opacity-50 rounded p-3">
                    <p className="text-sm font-semibold opacity-75">Insurance Anomalies</p>
                    <p className="text-2xl font-bold">{riskScore.insurance_anomalies_score}/20</p>
                  </div>
                  <div className="bg-white bg-opacity-50 rounded p-3">
                    <p className="text-sm font-semibold opacity-75">Coverage Gaps</p>
                    <p className="text-2xl font-bold">{riskScore.insurance_gaps_score}/15</p>
                  </div>
                  <div className="bg-white bg-opacity-50 rounded p-3">
                    <p className="text-sm font-semibold opacity-75">Revocation Risk</p>
                    <p className="text-2xl font-bold">{riskScore.revocation_risk_score}/15</p>
                  </div>
                  <div className="bg-white bg-opacity-50 rounded p-3">
                    <p className="text-sm font-semibold opacity-75">Regulatory Filing</p>
                    <p className="text-2xl font-bold">{riskScore.regulatory_filing_score}/5</p>
                  </div>
                </div>
                
                {/* Risk Factors */}
                <div className="mb-6">
                  <h3 className="font-bold mb-3 text-lg">Contributing Risk Factors:</h3>
                  <ul className="space-y-2">
                    {riskScore.risk_factors && riskScore.risk_factors.length > 0 ? (
                      riskScore.risk_factors.map((factor, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-red-500 font-bold mt-1">•</span>
                          <span className="opacity-90">{factor}</span>
                        </li>
                      ))
                    ) : (
                      <p className="text-slate-600">No risk factors identified</p>
                    )}
                  </ul>
                </div>
                
                {/* Recommendations */}
                <div className="bg-white bg-opacity-60 rounded-lg p-4">
                  <h3 className="font-bold mb-3">Recommended Actions:</h3>
                  <ol className="space-y-2 list-decimal list-inside">
                    {riskScore.recommendations && riskScore.recommendations.length > 0 ? (
                      riskScore.recommendations.map((rec, idx) => (
                        <li key={idx} className="opacity-90">{rec}</li>
                      ))
                    ) : (
                      <li className="opacity-90">No recommendations at this time</li>
                    )}
                  </ol>
                </div>
              </div>
            )}
            
            {/* Anomaly Alerts (Feature 3) */}
            {profile && profile.carrier_id && (
              <div className="bg-white rounded-lg shadow-lg p-6">
                <h2 className="text-2xl font-bold text-slate-900 mb-6">Anomaly Detection</h2>
                <AnomalyDetector carrierId={profile.carrier_id} />
              </div>
            )}
            
            {/* Insurance Status */}
            {profile.carrier && (
              <InsuranceStatusPanel carrier={profile.carrier} policies={profile.activePolicies} />
            )}
            
            {/* Underwriting Checklist */}
            {riskScore && (
              <div className="bg-white rounded-lg shadow-lg p-6">
                <h2 className="text-2xl font-bold text-slate-900 mb-6">Underwriting Summary</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 border border-slate-200 rounded-lg">
                    <p className="text-sm text-slate-600 mb-1">Total Risk Score</p>
                    <p className="text-3xl font-bold">{riskScore.total_risk_score}/100</p>
                  </div>
                  <div className="p-4 border border-slate-200 rounded-lg">
                    <p className="text-sm text-slate-600 mb-1">Risk Rating</p>
                    <p className={`text-3xl font-bold ${
                      riskScore.risk_rating === 'CRITICAL' ? 'text-red-600' :
                      riskScore.risk_rating === 'HIGH' ? 'text-orange-600' :
                      riskScore.risk_rating === 'MEDIUM' ? 'text-yellow-600' :
                      'text-green-600'
                    }`}>
                      {riskScore.risk_rating}
                    </p>
                  </div>
                  <div className="p-4 border border-slate-200 rounded-lg">
                    <p className="text-sm text-slate-600 mb-1">Insurance on File</p>
                    <p className="text-lg font-semibold">
                      {profile.carrier && profile.carrier.bipd_on_file > 0 ? '✓ Yes' : '✗ No'}
                    </p>
                  </div>
                  <div className="p-4 border border-slate-200 rounded-lg">
                    <p className="text-sm text-slate-600 mb-1">Active Policies</p>
                    <p className="text-lg font-semibold">{profile.activePolicies?.length || 0}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
        
        {searched && !profile && !loading && !error && (
          <div className="text-center py-12">
            <p className="text-slate-600 text-lg">No carrier found. Check USDOT number and try again.</p>
          </div>
        )}
      </div>
    </div>
  );
}