import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

export function useCarrierProfile(usdotNumber) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        setLoading(true);
        
        // 1. Get carrier info
        const { data: carrier, error: carrierError } = await supabase
          .from('carriers')
          .select('*')
          .eq('usdot_number', usdotNumber)
          .single();
        
        if (carrierError) throw carrierError;
        
        const docket = carrier.docket_number;
        
        // 2. Get active insurance policies (in parallel)
        const [
          { data: activePolicies },
          { data: riskScore },
          { data: activeAnomalies },
          { data: recentRevocations },
          { data: boc3Agent }
        ] = await Promise.all([
          supabase
            .from('insurance_policies')
            .select('*')
            .eq('docket_number', docket),
          supabase
            .from('risk_scores')
            .select('*')
            .eq('docket_number', docket)
            .single(),
          supabase
            .from('anomaly_alerts')
            .select('*')
            .eq('docket_number', docket)
            .eq('is_active', true),
          supabase
            .from('authority_history')
            .select('*')
            .eq('docket_number', docket)
            .eq('final_authority_action', 'REVOKED')
            .gte('final_authority_served_date', new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString())
            .order('final_authority_served_date', { ascending: false })
            .limit(1),
          supabase
            .from('boc3_agents')
            .select('*')
            .eq('docket_number', docket)
            .limit(1)
        ]);
        
        setProfile({
          carrier,
          activePolicies: activePolicies || [],
          riskScore: riskScore || null,
          activeAnomalies: activeAnomalies || [],
          recentRevocations: recentRevocations || [],
          boc3Agent: boc3Agent?.[0] || null
        });
        
        setError(null);
      } catch (err) {
        console.error('Error fetching carrier profile:', err);
        setError(err.message);
        setProfile(null);
      } finally {
        setLoading(false);
      }
    };
    
    if (usdotNumber) {
      fetchProfile();
    }
  }, [usdotNumber]);
  
  return { profile, loading, error };
}
