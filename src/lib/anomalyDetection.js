import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

/**
 * Calculate Z-score for anomaly detection
 * z = (x - mean) / std_dev
 * Anomaly threshold: |z| > 2.0
 */
function calculateZScore(value, mean, stdDev) {
  if (stdDev === 0) return 0;
  return (value - mean) / stdDev;
}

/**
 * Calculate mean and standard deviation
 */
function calculateStats(values) {
  const cleanValues = values.filter(v => v !== null && v !== undefined);
  if (cleanValues.length === 0) return { mean: 0, stdDev: 0 };
  
  const mean = cleanValues.reduce((a, b) => a + b, 0) / cleanValues.length;
  const variance = cleanValues.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / cleanValues.length;
  const stdDev = Math.sqrt(variance);
  
  return { mean, stdDev };
}

/**
 * ANOMALY 1: Insurance Policy Lapse Detection
 * Look for carriers with no active BIPD policy or gaps > 30 days
 */
export async function detectInsuranceLapses() {
  console.log('Detecting insurance lapses...');
  
  const { data: carriers, error: carrierError } = await supabase
    .from('carriers')
    .select('docket_number, usdot_number, legal_name, bipd_on_file');
  
  if (carrierError) throw carrierError;
  
  const alerts = [];
  
  for (const carrier of carriers) {
    // Check if BIPD is on file
    const { data: policies } = await supabase
      .from('insurance_policies')
      .select('effective_date, cancel_effective_date')
      .eq('docket_number', carrier.docket_number)
      .eq('insurance_type', 1); // 1 = BI&PD
    
    if (!policies || policies.length === 0) {
      alerts.push({
        docket_number: carrier.docket_number,
        usdot_number: carrier.usdot_number,
        carrier_legal_name: carrier.legal_name,
        anomaly_type: 'insurance_lapse',
        severity: 'CRITICAL',
        description: 'No active BI&PD insurance policy found',
        affected_policies: 0,
        current_value: 0,
        historical_baseline: 1,
        z_score: 99.0 // Extremely anomalous
      });
    } else {
      // Check for gaps in coverage
      const sortedPolicies = policies.sort((a, b) => 
        new Date(a.effective_date) - new Date(b.effective_date)
      );
      
      for (let i = 0; i < sortedPolicies.length - 1; i++) {
        const endDate = new Date(sortedPolicies[i].cancel_effective_date);
        const nextStartDate = new Date(sortedPolicies[i + 1].effective_date);
        const gapDays = Math.floor((nextStartDate - endDate) / (1000 * 60 * 60 * 24));
        
        if (gapDays > 30) {
          alerts.push({
            docket_number: carrier.docket_number,
            usdot_number: carrier.usdot_number,
            carrier_legal_name: carrier.legal_name,
            anomaly_type: 'insurance_lapse',
            severity: gapDays > 90 ? 'CRITICAL' : 'HIGH',
            description: `Insurance coverage gap of ${gapDays} days detected`,
            affected_policies: 1,
            current_value: gapDays,
            historical_baseline: 0,
            z_score: 5.0
          });
        }
      }
    }
  }
  
  return alerts;
}

/**
 * ANOMALY 2: Insurance Rejection Spike
 * Compare current rejections against carrier's historical baseline
 */
export async function detectRejectionSpikes() {
  console.log('Detecting insurance rejection spikes...');
  
  const { data: rejections, error: rejectionError } = await supabase
    .from('rejected_insurance')
    .select('docket_number, usdot_number');
  
  if (rejectionError) throw rejectionError;
  
  // Count rejections per carrier
  const rejectionCounts = {};
  rejections.forEach(r => {
    rejectionCounts[r.docket_number] = (rejectionCounts[r.docket_number] || 0) + 1;
  });
  
  // Get all carriers for baseline comparison
  const { data: carriers } = await supabase
    .from('carriers')
    .select('docket_number, usdot_number, legal_name');
  
  const counts = Object.values(rejectionCounts);
  const stats = calculateStats(counts);
  const alerts = [];
  
  for (const [docket, count] of Object.entries(rejectionCounts)) {
    const zScore = calculateZScore(count, stats.mean, stats.stdDev);
    
    // Anomaly threshold: 2+ standard deviations or > 3 rejections
    if (Math.abs(zScore) >= 2.0 || count > 3) {
      const carrier = carriers.find(c => c.docket_number === docket);
      
      alerts.push({
        docket_number: docket,
        usdot_number: carrier?.usdot_number,
        carrier_legal_name: carrier?.legal_name,
        anomaly_type: 'policy_rejection_spike',
        severity: count > 5 ? 'CRITICAL' : 'HIGH',
        description: `${count} insurance forms rejected (baseline: ${Math.round(stats.mean)})`,
        affected_policies: count,
        current_value: count,
        historical_baseline: Math.round(stats.mean),
        z_score: parseFloat(zScore.toFixed(2))
      });
    }
  }
  
  return alerts;
}

/**
 * ANOMALY 3: Authority Status Change
 * Flag recent authority losses or pending revocations
 */
export async function detectAuthorityAnomalies() {
  console.log('Detecting authority anomalies...');
  
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const threshold = thirtyDaysAgo.toISOString().split('T')[0];
  
  const { data: recentRevocations } = await supabase
    .from('authority_history')
    .select('docket_number, usdot_number, final_authority_action, final_authority_served_date')
    .or(`final_authority_action.eq.REVOKED,final_authority_action.eq.INVOLUNTARY REVOCATION`)
    .gte('final_authority_served_date', threshold);
  
  const { data: carriers } = await supabase
    .from('carriers')
    .select('docket_number, usdot_number, legal_name');
  
  const alerts = [];
  
  for (const revocation of recentRevocations || []) {
    const carrier = carriers.find(c => c.docket_number === revocation.docket_number);
    const daysSinceRevocation = Math.floor(
      (new Date() - new Date(revocation.final_authority_served_date)) / (1000 * 60 * 60 * 24)
    );
    
    alerts.push({
      docket_number: revocation.docket_number,
      usdot_number: revocation.usdot_number,
      carrier_legal_name: carrier?.legal_name,
      anomaly_type: 'authority_change',
      severity: daysSinceRevocation <= 7 ? 'CRITICAL' : 'HIGH',
      description: `${revocation.final_authority_action} ${daysSinceRevocation} days ago`,
      affected_policies: 0,
      current_value: daysSinceRevocation,
      historical_baseline: 30,
      z_score: 3.0
    });
  }
  
  return alerts;
}

/**
 * ANOMALY 4: Pending Insurance (Carriers awaiting policy approval)
 * Insurance posted but not yet effective = operational risk
 */
export async function detectPendingInsuranceAnomalies() {
  console.log('Detecting pending insurance anomalies...');
  
  const today = new Date().toISOString().split('T')[0];
  
  const { data: pendingPolicies } = await supabase
    .from('insurance_policies')
    .select('docket_number, usdot_number, policy_number, posted_date, effective_date')
    .gt('effective_date', today)
    .lt('posted_date', today);
  
  const { data: carriers } = await supabase
    .from('carriers')
    .select('docket_number, usdot_number, legal_name');
  
  // Group by carrier
  const byCarrier = {};
  (pendingPolicies || []).forEach(p => {
    if (!byCarrier[p.docket_number]) {
      byCarrier[p.docket_number] = [];
    }
    byCarrier[p.docket_number].push(p);
  });
  
  const alerts = [];
  
  for (const [docket, policies] of Object.entries(byCarrier)) {
    const carrier = carriers.find(c => c.docket_number === docket);
    const oldestPolicy = policies.reduce((a, b) => 
      new Date(a.posted_date) < new Date(b.posted_date) ? a : b
    );
    
    const daysWaiting = Math.floor(
      (new Date(today) - new Date(oldestPolicy.posted_date)) / (1000 * 60 * 60 * 24)
    );
    
    if (daysWaiting > 7) { // Pending for more than a week
      alerts.push({
        docket_number: docket,
        usdot_number: carrier?.usdot_number,
        carrier_legal_name: carrier?.legal_name,
        anomaly_type: 'pending_insurance',
        severity: daysWaiting > 14 ? 'HIGH' : 'MEDIUM',
        description: `${policies.length} insurance policies pending for ${daysWaiting} days`,
        affected_policies: policies.length,
        current_value: daysWaiting,
        historical_baseline: 3,
        z_score: 2.5
      });
    }
  }
  
  return alerts;
}

/**
 * Master Function: Detect All Anomalies and Save to DB
 */
export async function runAnomalyDetectionPipeline() {
  console.log('🔍 Starting anomaly detection pipeline...');
  
  try {
    // Collect all anomalies
    const allAnomalies = [];
    
    allAnomalies.push(...await detectInsuranceLapses());
    allAnomalies.push(...await detectRejectionSpikes());
    allAnomalies.push(...await detectAuthorityAnomalies());
    allAnomalies.push(...await detectPendingInsuranceAnomalies());
    
    console.log(`Found ${allAnomalies.length} anomalies`);
    
    // Clear old alerts and save new ones
    await supabase
      .from('anomaly_alerts')
      .update({ is_active: false })
      .eq('is_active', true);
    
    // Insert new alerts
    if (allAnomalies.length > 0) {
      const { error } = await supabase
        .from('anomaly_alerts')
        .insert(allAnomalies);
      
      if (error) {
        console.error('Error saving anomalies:', error);
      } else {
        console.log('✅ Anomalies saved to database');
      }
    }
    
    return allAnomalies;
  } catch (error) {
    console.error('❌ Anomaly detection pipeline failed:', error);
    throw error;
  }
}
