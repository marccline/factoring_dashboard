import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase'; // Make sure you have this set up

export function useCarrierProfile(usdotNumber) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!usdotNumber) {
      setProfile(null);
      setLoading(false);
      return;
    }

    const fetchCarrierProfile = async () => {
      setLoading(true);
      setError(null);

      try {
        // Fetch carrier data from Supabase
        const { data: carrierData, error: carrierError } = await supabase
          .from('carriers')
          .select('*')
          .eq('usdot_number', usdotNumber)
          .single();

        if (carrierError) {
          throw new Error(carrierError.message || 'Carrier not found');
        }

        if (!carrierData) {
          throw new Error('Carrier not found');
        }

        // Fetch active policies
        const { data: policiesData, error: policiesError } = await supabase
          .from('policies')
          .select('*')
          .eq('carrier_id', carrierData.id)
          .eq('is_active', true);

        if (policiesError) {
          console.error('Error fetching policies:', policiesError);
        }

        // Combine data into profile object
        const enrichedProfile = {
          ...carrierData,
          activePolicies: policiesData || [],
          carrier: {
            id: carrierData.id,
            name: carrierData.name,
            usdot_number: carrierData.usdot_number,
            bipd_on_file: carrierData.bipd_on_file || 0,
          },
          carrier_id: carrierData.id,
          docket_number: carrierData.docket_number,
        };

        setProfile(enrichedProfile);
        setLoading(false);
      } catch (err) {
        console.error('Error fetching carrier profile:', err);
        setError(err.message || 'Failed to fetch carrier profile');
        setLoading(false);
      }
    };

    fetchCarrierProfile();
  }, [usdotNumber]);

  return { profile, loading, error };
}