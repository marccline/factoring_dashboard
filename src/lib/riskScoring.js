import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

/**
 * SCORE 1: Authority Status (0-25 points, CRITICAL)
 * 
 * Scoring logic:
 * - No authority (N) = 25 points (CRITICAL)
 * - Inactive authority (I) = 20 points (HIGH)
 * - In revocation = 25 points (CRITICAL)
 * - Active authority = 0 points (SAFE)
 */
function scoreAuthorityStatus(carrier) {
  let score = 0;
  let factors = [];
  
  // Check common authority
  if (carrier.common_authority === 'N') {
    score += 25;
    factors.push('No common authority');
  } else if (carrier.common_authority === 'I') {
    score += 20;
    factors.push('Inactive common authority');
  } else if (carrier.common_authority_revocation === 'Y') {
    score += 25;
    factors.push('Common authority in revocation');
  }
  
  // Similar for contract and broker
  if (carrier.contract_authority === 'N') {
    score = Math.max(score, 15);
    factors.push('No contract authority');
  } else if (carrier.contract_authority_revocation === 'Y') {
    score += 15;
    factors.push('Contract authority in revocation');
  }
  
  return { score: Math.min(score, 25), factors };
}

/**
 * SCORE 2: Violations Trend (0-20 points, HIGH WEIGHT)
 * 
 * NOTE: FMCSA datasets don't include detailed violation data
 * Use proxy: Insurance rejections as indicator of regulatory friction
 */
async function scoreViolationsTrend(docket) {
  const { data: rejections } = await supabase
    .from('rejected_insurance')
    .select('rejected_date')
    .eq('docket_number', docket)
    .gte('rejected_date', new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString());
  
  const rejectionCount = rejections?.length || 0;
  let score = 0;
  let factors = [];
  
  if (rejectionCount >= 5) {
    score = 20;
    factors.push(`${rejectionCount} insurance rejections in past 90 days`);
  } else if (rejectionCount >= 3) {
    score = 12;
    factors.push(`${rejectionCount} insurance rejections in past 90 days`);
  } else if (rejectionCount >= 1) {
    score = 5;
    factors.push(`${rejectionCount} insurance rejections in past 90 days`);
  }
  
  return { score, factors };
}

/**
 * SCORE 3: Insurance Gaps/Anomalies (0-20 points, HIGH WEIGHT)
 */
async function scoreInsuranceAnomalies(carrier, docket) {
  let score = 0;
  let factors = [];
  
  // Check if BIPD coverage is on file
  if (!carrier.bipd_on_file || carrier.bipd_on_file === 0) {
    score += 20;
    factors.push('No BI&PD coverage on file');
    return { score, factors };
  }
  
  // Check if coverage is below requirement
  if (carrier.bipd_required && carrier.bipd_on_file < carrier.bipd_required) {
    const shortfall = carrier.bipd_required - carrier.bipd_on_file;
    score += Math.min(15, Math.ceil((shortfall / carrier.bipd_required) * 15));
    factors.push(`Insurance shortfall: $${shortfall}k below required`);
  }
  
  // Check for recent policy changes
  const { data: recentPolicies } = await supabase
    .from('insurance_history')
    .select('cancel_effective_date')
    .eq('docket_number', docket)
    .gte('cancel_effective_date', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString());
  
  if (recentPolicies && recentPolicies.length >= 2) {
    score += 8;
    factors.push('Multiple recent policy cancellations');
  }
  
  return { score: Math.min(score, 20), factors };
}

/**
 * SCORE 4: Insurance Coverage Gaps (0-15 points, MEDIUM)
 */
async function scoreInsuranceGaps(docket) {
  let score = 0;
  let factors = [];
  
  const { data: policies } = await supabase
    .from('insurance_policies')
    .select('effective_date, cancel_effective_date')
    .eq('docket_number', docket)
    .order('effective_date', { ascending: true });
  
  if (!policies || policies.length === 0) {
    return { score: 0, factors: [] };
  }
  
  // Check for gaps
  for (let i = 0; i < policies.length - 1; i++) {
    const endDate = new Date(policies[i].cancel_effective_date);
    const nextStartDate = new Date(policies[i + 1].effective_date);
    const gapDays = Math.floor((nextStartDate - endDate) / (1000 * 60 * 60 * 24));
    
    if (gapDays > 0) {
      score += Math.min(15, Math.ceil((gapDays / 365) * 15));
      factors.push(`${gapDays}-day coverage gap detected`);
      break;
    }
  }
  
  return { score: Math.min(score, 15), factors };
}

/**
 * SCORE 5: Revocation Risk (0-15 points, CRITICAL)
 */
async function scoreRevocationRisk(docket) {
  let score = 0;
  let factors = [];
  
  // Check for active revocation
  const { data: activeRevocations } = await supabase
    .from('revocations')
    .select('revocation_type, effective_date')
    .eq('docket_number', docket);
  
  if (activeRevocations && activeRevocations.length > 0) {
    score = 15;
    factors.push('Current revocation action in progress');
    return { score, factors };
  }
  
  // Check for recent revocations
  const { data: recentRevocations } = await supabase
    .from('authority_history')
    .select('final_authority_action, final_authority_served_date')
    .eq('docket_number', docket)
    .eq('final_authority_action', 'REVOKED')
    .gte('final_authority_served_date', new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString());
  
  if (recentRevocations && recentRevocations.length > 0) {
    score = 10;
    factors.push('Revocation within past 12 months');
  }
  
  return { score, factors };
}

/**
 * SCORE 6: Regulatory Filing Status (0-5 points, LOW)
 */
async function scoreRegulatoryStatus(docket) {
  let score = 0;
  let factors = [];
  
  const { data: rejections } = await supabase
    .from('rejected_insurance')
    .select('rejected_date')
    .eq('docket_number', docket)
    .eq('rejected_reason', 'Policy is not in System');
  
  if (rejections && rejections.length > 0) {
    score = 5;
    factors.push('Insurance filing not recognized by FMCSA');
  }
  
  return { score, factors };
}

/**
 * COMPOSITE RISK SCORE CALCULATION
 */
export async function calculateRiskScore(docket) {
  try {
    const { data: carrier, error } = await supabase
      .from('carriers')
      .select('*')
      .eq('docket_number', docket)
      .single();
    
    if (error || !carrier) {
      console.error('Carrier not found:', docket);
      return null;
    }
    
    // Calculate all components
    const authorityScore = scoreAuthorityStatus(carrier);
    const violationsScore = await scoreViolationsTrend(docket);
    const anomaliesScore = await scoreInsuranceAnomalies(carrier, docket);
    const gapsScore = await scoreInsuranceGaps(docket);
    const revocationScore = await scoreRevocationRisk(docket);
    const regulatoryScore = await scoreRegulatoryStatus(docket);
    
    // Weighted sum (total = 100)
    const totalScore = 
      authorityScore.score * 1.0 +    // 25 points
      violationsScore.score +          // 20 points
      anomaliesScore.score +           // 20 points
      gapsScore.score +                // 15 points
      revocationScore.score +          // 15 points
      regulatoryScore.score;           // 5 points
    
    // Compile all factors
    const allFactors = [
      ...authorityScore.factors,
      ...violationsScore.factors,
      ...anomaliesScore.factors,
      ...gapsScore.factors,
      ...revocationScore.factors,
      ...regulatoryScore.factors
    ];
    
    // Determine risk rating
    let riskRating;
    if (totalScore >= 70) {
      riskRating = 'CRITICAL';
    } else if (totalScore >= 50) {
      riskRating = 'HIGH';
    } else if (totalScore >= 25) {
      riskRating = 'MEDIUM';
    } else {
      riskRating = 'LOW';
    }
    
    // Generate recommendations
    const recommendations = generateRecommendations(allFactors, riskRating);
    
    return {
      docket_number: docket,
      usdot_number: carrier.usdot_number,
      carrier_legal_name: carrier.legal_name,
      authority_status_score: authorityScore.score,
      violations_trend_score: violationsScore.score,
      insurance_anomalies_score: anomaliesScore.score,
      insurance_gaps_score: gapsScore.score,
      revocation_risk_score: revocationScore.score,
      regulatory_filing_score: regulatoryScore.score,
      total_risk_score: Math.round(totalScore),
      risk_rating: riskRating,
      risk_factors: allFactors,
      recommendations: recommendations,
      data_freshness_date: new Date().toISOString().split('T')[0]
    };
  } catch (error) {
    console.error('Error calculating risk score:', error);
    throw error;
  }
}

/**
 * Generate actionable recommendations based on score and factors
 */
function generateRecommendations(factors, riskRating) {
  const recommendations = [];
  const factorText = factors.join(' | ').toLowerCase();
  
  if (riskRating === 'CRITICAL') {
    recommendations.push('URGENT: Escalate to risk committee immediately');
    recommendations.push('Review all active contracts with this carrier');
  }
  
  if (factorText.includes('no BI&PD')) {
    recommendations.push('Request proof of insurance before funding any advances');
  }
  
  if (factorText.includes('revocation')) {
    recommendations.push('Verify current operating authority status directly with FMCSA');
    recommendations.push('Do not extend any new credit until revocation is resolved');
  }
  
  if (factorText.includes('rejection')) {
    recommendations.push('Contact carrier to understand insurance compliance issues');
    recommendations.push('Require insurance clearance letter before proceeding');
  }
  
  if (factorText.includes('gap')) {
    recommendations.push('Confirm current insurance is in place and active');
    recommendations.push('Add insurance verification to underwriting checklist');
  }
  
  if (recommendations.length === 0) {
    recommendations.push('Standard underwriting review recommended');
    if (riskRating === 'HIGH') {
      recommendations.push('Schedule quarterly review of this account');
    }
  }
  
  return recommendations;
}

/**
 * Mass Calculate Risk Scores for All Carriers
 */
export async function calculateRiskScoresForAllCarriers() {
  console.log('🎯 Starting risk score calculation for all carriers...');
  
  const { data: carriers, error } = await supabase
    .from('carriers')
    .select('docket_number');
  
  if (error) throw error;
  
  const scores = [];
  let processed = 0;
  
  for (const carrier of carriers) {
    try {
      const score = await calculateRiskScore(carrier.docket_number);
      if (score) {
        scores.push(score);
        processed++;
        
        if (processed % 100 === 0) {
          console.log(`  Processed ${processed}/${carriers.length} carriers`);
        }
      }
    } catch (err) {
      console.error(`Error scoring ${carrier.docket_number}:`, err);
    }
  }
  
  // Upsert all scores to database
  if (scores.length > 0) {
    const { error: upsertError } = await supabase
      .from('risk_scores')
      .upsert(scores, { onConflict: 'docket_number' });
    
    if (upsertError) {
      console.error('Error upserting scores:', upsertError);
    } else {
      console.log(`✅ Calculated and saved ${scores.length} risk scores`);
    }
  }
  
  return scores;
}
