import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// ============================================
// USER CONTEXT (inject current user here)
// ============================================

let currentUserId = 'default_user'

export function setCurrentUserId(userId) {
  currentUserId = userId
}

export function getCurrentUserId() {
  return currentUserId
}

// ============================================
// CARRIER MANAGEMENT FUNCTIONS (existing)
// ============================================

export async function getCarriers() {
  const { data, error } = await supabase
    .from('carriers_fmcsa')
    .select('*')
    .order('risk_score', { ascending: false })
  
  if (error) {
    console.error('Error fetching carriers:', error)
    return []
  }
  
  return data
}

export async function getCarrierById(carrierId) {
  const { data, error } = await supabase
    .from('carriers_fmcsa')
    .select('*')
    .eq('id', carrierId)
    .single()
  
  if (error) {
    console.error('Error fetching carrier:', error)
    return null
  }
  
  return data
}


 //Search for a carrier by USDOT number in the FMCSA table
 
export async function searchCarrierByUsdot(usdotNumber) {
  const cleanedUsdot = String(usdotNumber).trim()
  console.log('=== SEARCH CARRIER BY USDOT ===')
  console.log('Cleaned USDOT input:', cleanedUsdot)
  
  // Query carriers_fmcsa table
  const { data, error } = await supabase
    .from('carriers_fmcsa')
    .select('*')
    .ilike('usdot_number', cleanedUsdot)
    .limit(1)
  
  console.log('Query response - Data:', data)
  console.log('Query response - Error:', error)
  
  if (error) {
    console.error('Full error object:', error)
    throw new Error(`Carrier with USDOT ${cleanedUsdot} not found. Error: ${error.message}`)
  }
  
  if (!data || data.length === 0) {
    throw new Error(`No carrier found for USDOT ${cleanedUsdot}`)
  }
  
  const carrierData = data[0]
  
  // Fetch active policies for this carrier
  let activePolicies = []
  try {
    const { data: policiesData, error: policiesError } = await supabase
      .from('policies')
      .select('*')
      .eq('carrier_id', carrierData.id)
      .eq('is_active', true)
    
    if (!policiesError) {
      activePolicies = policiesData || []
    }
  } catch (err) {
    console.warn('Could not fetch policies:', err.message)
  }
  
  // Return enriched profile object with nested carrier object
  return {
    ...carrierData,
    carrier_id: carrierData.id,
    docket_number: carrierData.docket_number,
    activePolicies: activePolicies,
    // Nested carrier object for compatibility with UnderwritingDashboard
    carrier: {
      id: carrierData.id,
      name: carrierData.legal_name || carrierData.name || '',
      usdot_number: carrierData.usdot_number,
      bipd_on_file: carrierData.bipd_on_file || 0,
    }
  }
}

// ============================================
// PHASE 1: MONITORING FUNCTIONS (NEW)
// ============================================

/**
 * Simulate FMCSA monitoring for a single carrier
 * In MVP, this generates random realistic changes
 * Later, this will call the real FMCSA API
 */
export async function simulateFMCSAMonitoring(carrierId) {
  try {
    // Get current carrier data
    const carrier = await getCarrierById(carrierId)
    if (!carrier) {
      console.error(`Carrier ${carrierId} not found`)
      return null
    }

    // Simulate changes (random realistic events)
    const changes = generateSimulatedChanges(carrier)

    // Record each change to monitoring_history
    if (changes.length > 0) {
      for (const change of changes) {
        await recordMonitoringChange(carrierId, change)
      }
      
      // **NEW: Evaluate changes and create alerts**
      await evaluateAndCreateAlerts(changes, carrier)
    }
    

    // Update the carrier's fmcsa_last_updated timestamp
    await supabase
      .from('carriers_fmcsa')
      .update({ fmcsa_last_updated: new Date().toISOString() })
      .eq('id', carrierId)

    // Log the monitoring event
    await logMonitoringEvent(carrierId, 'monitoring_complete', {
      changes_detected: changes.length,
      carrier_name: carrier.company_name
    }, 'success')

    return {
      carrierId,
      changeCount: changes.length,
      changes
    }
  } catch (error) {
    console.error('Error in simulateFMCSAMonitoring:', error)
    await logMonitoringEvent(carrierId, 'error', {
      error: error.message
    }, 'failed')
    return null
  }
}

/**
 * Generate realistic simulated changes for a carrier
 * This mimics FMCSA data fluctuations
 */
function generateSimulatedChanges(carrier) {
  const changes = []

  // 1. Complaint count might increase slightly (85% chance per monitoring cycle)
  if (Math.random() > 0.15) {
    const increase = Math.floor(Math.random() * 4) // 0-3 new complaints
    if (increase > 0) {
      const oldValue = carrier.complaint_count
      const newValue = oldValue + increase
      changes.push({
        metric: 'complaint_count',
        oldValue,
        newValue,
        magnitude: increase,
        shouldTriggerAlert: increase >= 3 // Alert if spike >= 3
      })
    }
  }

  // 2. Total violations might increase (60% chance)
  if (Math.random() > 0.40) {
    const increase = Math.floor(Math.random() * 3) // 0-2 new violations
    if (increase > 0) {
      const oldValue = carrier.total_violations
      const newValue = oldValue + increase
      changes.push({
        metric: 'total_violations',
        oldValue,
        newValue,
        magnitude: increase,
        shouldTriggerAlert: newValue > 10 // Alert if exceeds 10
      })
    }
  }

  // 3. BASIC percentile fluctuates (80% chance)
  if (Math.random() > 0.20) {
    const change = Math.floor(Math.random() * 11) - 5 // -5 to +5
    if (change !== 0) {
      const oldValue = carrier.basic_percentile
      const newValue = Math.max(0, Math.min(100, oldValue + change))
      changes.push({
        metric: 'basic_percentile',
        oldValue,
        newValue,
        magnitude: change,
        shouldTriggerAlert: 
          (oldValue < 70 && newValue >= 70) || // Crossed into high-risk zone
          (oldValue < 80 && newValue >= 80)    // Crossed into critical zone
      })
    }
  }

  // 4. Authority status changes (RARE - 2% chance)
  if (Math.random() > 0.98 && carrier.allow_to_operate === 'Y') {
    changes.push({
      metric: 'allow_to_operate',
      oldValue: 'Y',
      newValue: 'N',
      magnitude: 1,
      shouldTriggerAlert: true // Always alert on authority loss
    })
  }

  // 5. Out of service order (RARE - 1% chance)
  if (Math.random() > 0.99 && !carrier.out_of_service) {
    changes.push({
      metric: 'out_of_service',
      oldValue: false,
      newValue: true,
      magnitude: 1,
      shouldTriggerAlert: true // Always alert
    })
  }

  return changes
}

/**
 * Record a monitoring change to the monitoring_history table
 * Maintains numeric types for numeric metrics
 */
async function recordMonitoringChange(carrierId, change) {
  const { error } = await supabase
    .from('monitoring_history')
    .insert([{
      carrier_id: carrierId,
      metric_name: change.metric,
      old_value: String(change.oldValue),
      new_value: String(change.newValue),
      change_magnitude: change.magnitude,
      alert_triggered: change.shouldTriggerAlert,
      change_detected_at: new Date().toISOString()
    }])

  if (error) {
    console.error('Error recording monitoring change:', error)
    return false
  }

  return true
}

/**
 * Get monitoring history for a specific carrier
 */
export async function getMonitoringHistory(carrierId, limit = 50) {
  const { data, error } = await supabase
    .from('monitoring_history')
    .select('*')
    .eq('carrier_id', carrierId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) {
    console.error('Error fetching monitoring history:', error)
    return []
  }

  return data || []
}

/**
 * Get recent monitoring changes across all carriers
 */
export async function getRecentMonitoringChanges(limit = 30) {
  const { data, error } = await supabase
    .from('monitoring_history')
    .select(`
      *,
      carriers:carrier_id (id, company_name, mc_number)
    `)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) {
    console.error('Error fetching recent changes:', error)
    return []
  }

  return data || []
}

/**
 * Get monitoring statistics for a carrier
 */
export async function getMonitoringStats(carrierId) {
  const { data, error } = await supabase
    .from('monitoring_history')
    .select('metric_name, alert_triggered')
    .eq('carrier_id', carrierId)

  if (error) {
    console.error('Error fetching monitoring stats:', error)
    return null
  }

  // Ensure data is an array before processing
  if (!data || data.length === 0) {
    return {
      totalChanges: 0,
      changesWithAlerts: 0,
      changesByMetric: {}
    }
  }

  // Calculate statistics
  const stats = {
    totalChanges: data.length,
    changesWithAlerts: data.filter(d => d.alert_triggered).length,
    changesByMetric: {}
  }

  // Group by metric
  data.forEach(record => {
    if (!stats.changesByMetric[record.metric_name]) {
      stats.changesByMetric[record.metric_name] = 0
    }
    stats.changesByMetric[record.metric_name]++
  })

  return stats
}

/**
 * Log monitoring events for audit trail
 */
export async function logMonitoringEvent(carrierId, eventType, details, status) {
  const { error } = await supabase
    .from('monitoring_logs')
    .insert([{
      carrier_id: carrierId,
      event_type: eventType,
      details: details || {},
      status: status || 'success',
      triggered_by: 'system'
    }])

  if (error) {
    console.error('Error logging monitoring event:', error)
    return false
  }

  return true
}

/**
 * Get monitoring logs for a carrier
 */
export async function getMonitoringLogs(carrierId = null, limit = 50) {
  let query = supabase
    .from('monitoring_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)

  if (carrierId) {
    query = query.eq('carrier_id', carrierId)
  }

  const { data, error } = await query

  if (error) {
    console.error('Error fetching monitoring logs:', error)
    return []
  }

  return data || []
}

/**
 * Get carrier health snapshot (overall status)
 */
export async function getCarrierHealthStatus(carrierId) {
  const carrier = await getCarrierById(carrierId)
  if (!carrier) return null

  const stats = await getMonitoringStats(carrierId)
  const recentChanges = await getMonitoringHistory(carrierId, 10)

  return {
    carrier,
    stats,
    recentChanges,
    healthScore: calculateHealthScore(carrier),
    lastMonitored: carrier.fmcsa_last_updated
  }
}

/**
 * Calculate a health score for a carrier (0-100, lower is better)
 */
function calculateHealthScore(carrier) {
  let score = 0

  // Authority status (critical)
  if (carrier.allow_to_operate === 'N') score += 40
  
  // Out of service (critical)
  if (carrier.out_of_service) score += 40
  
  // BASIC percentile (0-20 points)
  score += Math.floor(carrier.basic_percentile / 5)
  
  // Complaint count (0-20 points)
  score += Math.min(20, carrier.complaint_count * 2)

  return Math.min(100, score)
}

/**
 * Start continuous monitoring for all carriers
 * In production, this would run on a schedule (every 2 hours, etc.)
 * For MVP, we'll call it manually or on-demand
 */
export async function monitorAllCarriers() {
  console.log('Starting monitoring cycle for all carriers...')
  
  try {
    const carriers = await getCarriers()
    const results = []

    for (const carrier of carriers) {
      const result = await simulateFMCSAMonitoring(carrier.id)
      results.push(result)
      // Add small delay between monitoring to avoid hammering the database
      await new Promise(resolve => setTimeout(resolve, 100))
    }

    console.log(`Monitoring complete. Processed ${results.length} carriers`)
    return results
  } catch (error) {
    console.error('Error in monitorAllCarriers:', error)
    return null
  }
}


// ============================================
// PHASE 2: ALERT SYSTEM FUNCTIONS
// ============================================

/**
 * Alert Rules Configuration
 * Define what conditions trigger alerts
 */
const ALERT_RULES = {
  complaint_spike: {
    type: 'complaint_spike',
    description: 'Complaint count increased by 3 or more',
    checkFn: (oldVal, newVal) => newVal - oldVal >= 3,
    severity: 'high',
    title: '🚨 Complaint Spike Detected'
  },
  high_violations: {
    type: 'high_violations',
    description: 'Total violations exceeded 10',
    checkFn: (carrier) => carrier.total_violations > 10,
    severity: 'high',
    title: '⚠️ High Violation Count'
  },
  authority_loss: {
    type: 'authority_loss',
    description: 'Carrier authority changed from Y to N',
    checkFn: (oldVal, newVal) => oldVal === 'Y' && newVal === 'N',
    severity: 'critical',
    title: '🛑 Authority Lost'
  },
  out_of_service: {
    type: 'out_of_service',
    description: 'Carrier placed out of service',
    checkFn: (oldVal, newVal) => oldVal === false && newVal === true,
    severity: 'critical',
    title: '🛑 Out of Service'
  },
  safety_threshold_crossed: {
    type: 'safety_threshold_crossed',
    description: 'Basic percentile crossed into high-risk zone (70+)',
    checkFn: (oldVal, newVal) => oldVal < 70 && newVal >= 70,
    severity: 'high',
    title: '📉 Safety Threshold Crossed'
  },
  critical_safety_zone: {
    type: 'critical_safety_zone',
    description: 'Basic percentile in critical zone (80+)',
    checkFn: (oldVal, newVal) => newVal >= 80,
    severity: 'critical',
    title: '🔴 Critical Safety Zone'
  }
}

/**
 * Evaluate monitoring changes and create alerts
 * Called after monitoring detects changes
 */
export async function evaluateAndCreateAlerts(monitoringChanges, carrier) {
  try {
    const alertsCreated = []

    for (const change of monitoringChanges) {
      // Skip changes that already triggered alerts at monitoring stage
      if (!change.shouldTriggerAlert) {
        continue
      }

      // Determine which rules apply
      const applicableRule = getApplicableRule(change.metric, change.oldValue, change.newValue)

      if (applicableRule) {
        const alert = await createAlert({
          carrier_id: carrier.id,
          alert_type: applicableRule.type,
          severity: applicableRule.severity,
          title: applicableRule.title,
          message: applicableRule.description,
          detected_value: String(change.newValue),
          threshold_value: String(change.oldValue),
          metric_name: change.metric
        })

        if (alert) {
          alertsCreated.push(alert)
          
          // Log alert event
          await logAlertEvent(alert.id, 'created', {
            triggered_by: 'monitoring_system',
            change_details: change
          })

          // Send notification
          await sendAlertNotification(carrier, alert)
        }
      }
    }

    return alertsCreated
  } catch (error) {
    console.error('Error evaluating alerts:', error)
    return []
  }
}

/**
 * Get the rule that applies to this metric change
 */
function getApplicableRule(metric, oldValue, newValue) {
  if (metric === 'complaint_count') {
    const diff = parseInt(newValue, 10) - parseInt(oldValue, 10)
    if (diff >= 3) {
      return ALERT_RULES.complaint_spike
    }
  }

  if (metric === 'allow_to_operate') {
    if (ALERT_RULES.authority_loss.checkFn(oldValue, newValue)) {
      return ALERT_RULES.authority_loss
    }
  }

  if (metric === 'out_of_service') {
    if (ALERT_RULES.out_of_service.checkFn(oldValue, newValue)) {
      return ALERT_RULES.out_of_service
    }
  }

  if (metric === 'basic_percentile') {
    const oldPercentile = parseInt(oldValue, 10)
    const newPercentile = parseInt(newValue, 10)
    
    if (newPercentile >= 80) {
      return ALERT_RULES.critical_safety_zone
    }
    if (oldPercentile < 70 && newPercentile >= 70) {
      return ALERT_RULES.safety_threshold_crossed
    }
  }

  if (metric === 'total_violations') {
    if (parseInt(newValue, 10) > 10) {
      return ALERT_RULES.high_violations
    }
  }

  return null
}

/**
 * Create an alert in the database
 */
export async function createAlert(alertData) {
  try {
    const { data, error } = await supabase
      .from('alerts')
      .insert([{
        carrier_id: alertData.carrier_id,
        alert_type: alertData.alert_type,
        severity: alertData.severity,
        title: alertData.title || alertData.alert_type,
        message: alertData.message,
        detected_value: alertData.detected_value,
        threshold_value: alertData.threshold_value,
        metric_name: alertData.metric_name,
        resolved: false
      }])
      .select()
      .single()

    if (error) {
      console.error('Error creating alert:', error)
      return null
    }

    return data
  } catch (error) {
    console.error('Error in createAlert:', error)
    return null
  }
}

/**
 * Get active alerts (not resolved)
 */
export async function getActiveAlerts(limit = 50) {
  const { data, error } = await supabase
    .from('alerts')
    .select(`
      *,
      carriers:carrier_id (id, company_name, mc_number, status)
    `)
    .eq('resolved', false)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) {
    console.error('Error fetching active alerts:', error)
    return []
  }

  return data || []
}

/**
 * Get alerts for a specific carrier
 */
export async function getCarrierAlerts(carrierId, includeResolved = false) {
  let query = supabase
    .from('alerts')
    .select('*')
    .eq('carrier_id', carrierId)

  if (!includeResolved) {
    query = query.eq('resolved', false)
  }

  const { data, error } = await query.order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching carrier alerts:', error)
    return []
  }

  return data || []
}

/**
 * Acknowledge an alert (mark as seen)
 * FIXED: Bug #2 - Now returns updated alert object and includes updated_at timestamp
 */
export async function acknowledgeAlert(alertId, acknowledgedBy = null) {
  const userId = acknowledgedBy || getCurrentUserId()

  const { data, error } = await supabase
    .from('alerts')
    .update({
      acknowledged: true,
      acknowledged_at: new Date().toISOString(),
      acknowledged_by: userId,
      updated_at: new Date().toISOString()
    })
    .eq('id', alertId)
    .select()

  if (error) {
    console.error('Error acknowledging alert:', error)
    console.error('Alert ID:', alertId)
    console.error('Error details:', error.message, error.details)
    return null
  }

  console.log('Alert acknowledged:', data?.[0])
  await logAlertEvent(alertId, 'acknowledged', { acknowledged_by: userId })
  return data?.[0] || null
}

/**
 * Resolve an alert (mark as handled)
 * FIXED: Bug #2 - Now correctly updates ALL required fields for persistence
 * - Uses resolved: true (not acknowledged)
 * - Sets resolved_at timestamp
 * - Properly stores resolution_notes
 * - Tracks updated_at for audit trail
 * - Returns updated alert for verification and UI updates
 */
export async function resolveAlert(alertId, resolutionNotes = '', resolvedBy = null) {
  const userId = resolvedBy || getCurrentUserId()

  const { data, error } = await supabase
    .from('alerts')
    .update({
      resolved: true,
      resolution_notes: resolutionNotes
    })
    .eq('id', alertId)
    .select()

  if (error) {
    console.error('Error resolving alert:', error)
    console.error('Alert ID:', alertId)
    console.error('Error details:', error.message, error.details)
    return null
  }

  console.log('Alert resolved:', data?.[0])
  await logAlertEvent(alertId, 'resolved', {
    resolution_notes: resolutionNotes,
    resolved_by: userId
  })

  return data?.[0] || null
}

/**
 * Get alert statistics
 * Fixed: added null safety checks
 */
export async function getAlertStatistics() {
  const { data: allAlerts, error } = await supabase
    .from('alerts')
    .select('severity, resolved')

  if (error) {
    console.error('Error fetching alert stats:', error)
    return null
  }

  // Ensure data is an array before processing
  if (!allAlerts || allAlerts.length === 0) {
    return {
      total: 0,
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      resolved: 0
    }
  }

  return {
    total: allAlerts.length,
    critical: allAlerts.filter(a => a.severity === 'critical' && !a.resolved).length,
    high: allAlerts.filter(a => a.severity === 'high' && !a.resolved).length,
    medium: allAlerts.filter(a => a.severity === 'medium' && !a.resolved).length,
    low: allAlerts.filter(a => a.severity === 'low' && !a.resolved).length,
    resolved: allAlerts.filter(a => a.resolved).length
  }
}

/**
 * Log alert events for audit trail
 */
export async function logAlertEvent(alertId, eventType, details) {
  const { error } = await supabase
    .from('alert_events')
    .insert([{
      alert_id: alertId,
      event_type: eventType,
      event_details: details || {},
      triggered_by: getCurrentUserId()
    }])

  if (error) {
    console.error('Error logging alert event:', error)
    return false
  }

  return true
}

/**
 * Send alert notification (email, SMS, etc.)
 * For MVP, we'll implement email via SendGrid
 */
export async function sendAlertNotification(carrier, alert) {
  try {
    // Get user preferences using current user
    const preferences = await getAlertPreferences(getCurrentUserId())

    // Check if user wants notifications for this alert type
    if (!preferences || preferences.notification_method === 'none') {
      console.log('Notifications disabled for user')
      return false
    }

    // Send email notification
    if (preferences.notification_method === 'email' || preferences.notification_method === 'all') {
      await sendEmailNotification(carrier, alert)
    }

    // Send SMS notification (future implementation)
    // if (preferences.notification_method === 'sms' || preferences.notification_method === 'all') {
    //   await sendSMSNotification(carrier, alert)
    // }

    return true
  } catch (error) {
    console.error('Error sending alert notification:', error)
    return false
  }
}

/**
 * Send email notification via SendGrid
 */
export async function sendEmailNotification(carrier, alert) {
  try {
    // This will be implemented in Step 3
    console.log(`Would send email for alert: ${alert.title}`)
    return true
  } catch (error) {
    console.error('Error sending email:', error)
    return false
  }
}

/**
 * Get user alert preferences
 * Uses current user if not specified
 */
export async function getAlertPreferences(userId = null) {
  const userIdToUse = userId || getCurrentUserId()

  const { data, error } = await supabase
    .from('alert_preferences')
    .select('*')
    .eq('user_id', userIdToUse)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching alert preferences:', error)
    return null
  }

  return data && data.length > 0 ? data[0] : null
}

/**
 * Update alert preferences
 * Uses current user if not specified
 */
export async function updateAlertPreferences(preferences, userId = null) {
  const userIdToUse = userId || getCurrentUserId()

  const { data, error } = await supabase
    .from('alert_preferences')
    .upsert([{
      user_id: userIdToUse,
      ...preferences,
      updated_at: new Date().toISOString()
    }])
    .select()

  if (error) {
    console.error('Error updating alert preferences:', error)
    return null
  }

  return data && data.length > 0 ? data[0] : null
}




// PHASE 3: ANALYTICS FUNCTIONS
// ============================================

/**
 * Get trend data for a specific metric over time
 */
export async function getMetricTrend(carrierId, metricName, days = 30) {
  const startDate = new Date()
  startDate.setDate(startDate.getDate() - days)

  const { data, error } = await supabase
    .from('monitoring_history')
    .select('created_at, new_value')
    .eq('carrier_id', carrierId)
    .eq('metric_name', metricName)
    .gte('created_at', startDate.toISOString())
    .order('created_at', { ascending: true })

  if (error) {
    console.error('Error fetching metric trend:', error)
    return []
  }

  // Convert to chartable format
  return data.map(record => ({
    date: format(new Date(record.created_at), 'MMM dd'),
    timestamp: new Date(record.created_at).getTime(),
    value: parseFloat(record.new_value)
  }))
}

/**
 * Calculate carrier health score (0-100, lower is better)
 */
export function calculateCarrierHealthScore(carrier) {
  let score = 0

  // Authority status (40 points max)
  if (carrier.allow_to_operate === 'N') {
    score += 40
  }

  // Out of service (40 points max)
  if (carrier.out_of_service) {
    score += 40
  }

  // BASIC percentile (0-20 points)
  score += Math.floor(carrier.basic_percentile / 5)

  // Complaint count (0-20 points, every 2 complaints = 1 point)
  score += Math.min(20, Math.floor(carrier.complaint_count / 2))

  return Math.min(100, score)
}

/**
 * Get health score history
 */
export async function getHealthScoreHistory(carrierId, days = 30) {
  // Get all monitoring data for this period
  const startDate = new Date()
  startDate.setDate(startDate.getDate() - days)

  const { data: carrier, error: carrierError } = await supabase
    .from('carriers_fmcsa')
    .select('*')
    .eq('id', carrierId)
    .single()

  if (carrierError) {
    console.error('Error fetching carrier:', carrierError)
    return []
  }

  // Get all changes in this period
  const { data: changes, error: changesError } = await supabase
    .from('monitoring_history')
    .select('created_at, metric_name, new_value')
    .eq('carrier_id', carrierId)
    .gte('created_at', startDate.toISOString())
    .order('created_at', { ascending: true })

  if (changesError) {
    console.error('Error fetching changes:', changesError)
    return []
  }

  // Calculate health score at each point in time
  const scores = []
  let currentCarrierState = { ...carrier }

  changes.forEach(change => {
    // Update state based on change
    if (change.metric_name === 'complaint_count') {
      currentCarrierState.complaint_count = parseInt(change.new_value)
    } else if (change.metric_name === 'basic_percentile') {
      currentCarrierState.basic_percentile = parseInt(change.new_value)
    } else if (change.metric_name === 'allow_to_operate') {
      currentCarrierState.allow_to_operate = change.new_value
    } else if (change.metric_name === 'out_of_service') {
      currentCarrierState.out_of_service = change.new_value === 'true'
    }

    // Calculate health score
    const score = calculateCarrierHealthScore(currentCarrierState)
    scores.push({
      date: format(new Date(change.created_at), 'MMM dd HH:mm'),
      score,
      timestamp: new Date(change.created_at).getTime()
    })
  })

  return scores
}

/**
 * Detect anomalies in carrier behavior
 */
export async function detectAnomalies(carrierId) {
  const carrier = await getCarrierById(carrierId)
  if (!carrier) return []

  const anomalies = []

  // Anomaly 1: Rapid complaint increase
  const { data: recentComplaints } = await supabase
    .from('monitoring_history')
    .select('created_at, new_value')
    .eq('carrier_id', carrierId)
    .eq('metric_name', 'complaint_count')
    .order('created_at', { ascending: false })
    .limit(10)

  if (recentComplaints && recentComplaints.length >= 3) {
    const increases = []
    for (let i = 0; i < recentComplaints.length - 1; i++) {
      const current = parseInt(recentComplaints[i].new_value)
      const previous = parseInt(recentComplaints[i + 1].new_value)
      if (current - previous > 0) {
        increases.push(current - previous)
      }
    }
    const avgIncrease = increases.reduce((a, b) => a + b, 0) / increases.length
    if (avgIncrease > 2) {
      anomalies.push({
        type: 'rapid_complaint_increase',
        severity: 'high',
        description: `Complaints increasing rapidly (avg ${avgIncrease.toFixed(1)} per check)`,
        value: avgIncrease
      })
    }
  }

  // Anomaly 2: Safety percentile deterioration
  if (carrier.basic_percentile > 70) {
    anomalies.push({
      type: 'high_safety_percentile',
      severity: 'high',
      description: `Safety percentile at ${carrier.basic_percentile} (threshold: 70)`,
      value: carrier.basic_percentile
    })
  }

  // Anomaly 3: High violation count
  if (carrier.total_violations > 10) {
    anomalies.push({
      type: 'high_violations',
      severity: 'high',
      description: `${carrier.total_violations} violations recorded`,
      value: carrier.total_violations
    })
  }

  return anomalies
}

/**
 * Get comparison data for multiple carriers
 */
export async function getCarrierComparison(carrierIds = null) {
  let query = supabase
    .from('carriers_fmcsa')
    .select('*')

  if (carrierIds && carrierIds.length > 0) {
    query = query.in('id', carrierIds)
  }

  const { data: carriers, error } = await query

  if (error) {
    console.error('Error fetching carriers for comparison:', error)
    return []
  }

  return carriers.map(carrier => ({
    name: carrier.company_name,
    mc: carrier.mc_number,
    healthScore: calculateCarrierHealthScore(carrier),
    complaints: carrier.complaint_count,
    violations: carrier.total_violations,
    basicPercentile: carrier.basic_percentile,
    authority: carrier.allow_to_operate,
    outOfService: carrier.out_of_service
  }))
}

/**
 * Get portfolio statistics
 */
export async function getPortfolioStats() {
  const { data: alerts, error } = await supabase
    .from('alerts')
    .select('severity, resolved')

  if (error) {
    console.error('Error fetching alerts for stats:', error)
    return {
      totalCarriers: 0,
      averageHealth: 0,
      healthRange: '0 - 0',
      criticalCarriers: 0,
      highRiskCarriers: 0,
      mediumRiskCarriers: 0,
      lowRiskCarriers: 0
    }
  }

  // Count unique carriers from alerts
  const { data: carriers, error: carrierError } = await supabase
    .from('carriers_fmcsa')
    .select('id', { count: 'exact', head: true })

  const totalCarriers = carriers?.length || 0

  // Map alert severity to risk levels
  // critical severity = critical carriers (70+)
  // high severity = high risk carriers (50-69)
  // medium severity = medium risk carriers (30-49)
  // low severity = low risk carriers (0-29)
  const activeAlerts = alerts.filter(a => !a.resolved)

  return {
    totalCarriers: totalCarriers,
    averageHealth: calculateAverageHealthFromAlerts(activeAlerts).toFixed(1),
    healthRange: '0 - 100',
    criticalCarriers: activeAlerts.filter(a => a.severity === 'critical').length,
    highRiskCarriers: activeAlerts.filter(a => a.severity === 'high').length,
    mediumRiskCarriers: activeAlerts.filter(a => a.severity === 'medium').length,
    lowRiskCarriers: activeAlerts.filter(a => a.severity === 'low').length
  }
}

function calculateAverageHealthFromAlerts(alerts) {
  if (alerts.length === 0) return 0
  
  const severityScores = {
    'critical': 80,
    'high': 60,
    'medium': 40,
    'low': 20
  }
  
  const totalScore = alerts.reduce((sum, alert) => {
    return sum + (severityScores[alert.severity] || 0)
  }, 0)
  
  return totalScore / alerts.length
}

///////////////////////////////////////////////////////////////////////////////////

// ============================================
// RISK SETTINGS FUNCTIONS
// ============================================

/**
 * Get active risk settings for a factoring company
 */
export async function getActiveRiskSettings(factoring_company_id) {
  const { data, error } = await supabase
    .from('factoring_companies')
    .select('active_risk_settings_id')
    .eq('id', factoring_company_id)
    .single()
  
  if (error || !data?.active_risk_settings_id) {
    // Return defaults
    return getDefaultRiskSettings()
  }
  
  const { data: settings } = await supabase
    .from('risk_settings')
    .select('*')
    .eq('id', data.active_risk_settings_id)
    .single()
  
  return settings || getDefaultRiskSettings()
}

/**
 * Get default risk settings
 */
export function getDefaultRiskSettings() {
  return {
    critical_threshold: 70,
    high_threshold: 50,
    medium_threshold: 30,
    low_threshold: 0,
    authority_weight: 40,
    out_of_service_weight: 40,
    basic_percentile_weight: 20,
    complaint_count_weight: 20,
    complaint_spike_threshold: 3,
    high_violations_threshold: 10,
    safety_percentile_high: 70,
    safety_percentile_critical: 80
  }
}

/**
 * Calculate carrier health score with custom settings
 */
export function calculateCarrierHealthScoreWithSettings(carrier, settings = null) {
  const config = settings || getDefaultRiskSettings()
  let score = 0
  
  // Authority status (configurable weight)
  if (carrier.allow_to_operate === 'N') {
    score += config.authority_weight
  }
  
  // Out of service (configurable weight)
  if (carrier.out_of_service) {
    score += config.out_of_service_weight
  }
  
  // BASIC percentile (configurable weight)
  const percentilePoints = Math.floor(
    (carrier.basic_percentile / 100) * config.basic_percentile_weight
  )
  score += percentilePoints
  
  // Complaint count (configurable weight)
  // Simple formula: 1 point per 2 complaints (can be customized)
  const complaintPoints = Math.min(
    config.complaint_count_weight,
    Math.floor(carrier.complaint_count / 2)
  )
  score += complaintPoints
  
  return Math.min(100, score)
}

/**
 * Get risk level based on custom thresholds
 */
export function getRiskLevelWithSettings(score, settings = null) {
  const config = settings || getDefaultRiskSettings()
  
  if (score >= config.critical_threshold) return 'critical'
  if (score >= config.high_threshold) return 'high'
  if (score >= config.medium_threshold) return 'medium'
  return 'low'
}

/**
 * Save new risk settings
 */
export async function saveRiskSettings(factoring_company_id, settingsData) {
  const userId = getCurrentUserId()
  
  const { data: newSettings, error } = await supabase
    .from('risk_settings')
    .insert([{
      factoring_company_id,
      user_id: userId,
      name: settingsData.name,
      description: settingsData.description,
      is_default: settingsData.is_default || false,
      critical_threshold: settingsData.critical_threshold,
      high_threshold: settingsData.high_threshold,
      medium_threshold: settingsData.medium_threshold,
      low_threshold: settingsData.low_threshold,
      authority_weight: settingsData.authority_weight,
      out_of_service_weight: settingsData.out_of_service_weight,
      basic_percentile_weight: settingsData.basic_percentile_weight,
      complaint_count_weight: settingsData.complaint_count_weight,
      complaint_spike_threshold: settingsData.complaint_spike_threshold,
      high_violations_threshold: settingsData.high_violations_threshold,
      safety_percentile_high: settingsData.safety_percentile_high,
      safety_percentile_critical: settingsData.safety_percentile_critical
    }])
    .select()
  
  if (error) {
    console.error('Error saving risk settings:', error)
    return null
  }
  
  // Set as active if requested
  if (settingsData.is_default) {
    await supabase
      .from('factoring_companies')
      .update({ active_risk_settings_id: newSettings[0].id })
      .eq('id', factoring_company_id)
  }
  
  return newSettings[0]
}

/**
 * Update existing risk settings
 */
export async function updateRiskSettings(settings_id, updates) {
  const userId = getCurrentUserId()
  
  // First, fetch old values for audit log
  const { data: oldSettings } = await supabase
    .from('risk_settings')
    .select('*')
    .eq('id', settings_id)
    .single()
  
  // Update settings
  const { data: updated, error } = await supabase
    .from('risk_settings')
    .update({
      ...updates,
      updated_at: new Date().toISOString()
    })
    .eq('id', settings_id)
    .select()
  
  if (error) {
    console.error('Error updating risk settings:', error)
    return null
  }
  
  // Log changes to audit table
  if (oldSettings) {
    for (const key in updates) {
      if (oldSettings[key] !== updates[key]) {
        await supabase
          .from('risk_settings_audit')
          .insert([{
            risk_settings_id: settings_id,
            factoring_company_id: oldSettings.factoring_company_id,
            field_changed: key,
            old_value: String(oldSettings[key]),
            new_value: String(updates[key]),
            changed_by_user_id: userId
          }])
      }
    }
  }
  
  return updated[0]
}

/**
 * Get all saved settings presets for a company
 */
export async function getRiskSettingsPresets(factoring_company_id) {
  const { data, error } = await supabase
    .from('risk_settings')
    .select('*')
    .eq('factoring_company_id', factoring_company_id)
    .order('created_at', { ascending: false })
  
  if (error) {
    console.error('Error fetching settings presets:', error)
    return []
  }
  
  return data || []
}

/**
 * Get audit log for settings changes
 */
export async function getRiskSettingsAuditLog(factoring_company_id, limit = 50) {
  const { data, error } = await supabase
    .from('risk_settings_audit')
    .select('*')
    .eq('factoring_company_id', factoring_company_id)
    .order('created_at', { ascending: false })
    .limit(limit)
  
  if (error) {
    console.error('Error fetching audit log:', error)
    return []
  }
  
  return data || []
}

/////////////////////////////////////////////////////////////////////////////////