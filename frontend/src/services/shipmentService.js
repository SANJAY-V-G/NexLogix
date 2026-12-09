/**
 * shipmentService.js
 * Handles all shipment-related API calls to the ASP.NET Core backend.
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

function authHeaders(token) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

/**
 * Fetch a paginated list of shipments.
 * @param {string} token - JWT auth token
 * @param {object} params - { page, pageSize, status, customerId }
 */
export async function getShipments(token, params = {}) {
  const query = new URLSearchParams(params).toString();
  const response = await fetch(`${API_BASE}/api/shipments?${query}`, {
    headers: authHeaders(token),
  });
  if (!response.ok) throw new Error('Failed to fetch shipments.');
  return response.json();
}

/**
 * Fetch a single shipment by ID.
 * @param {string} token
 * @param {number} id
 */
export async function getShipmentById(token, id) {
  const response = await fetch(`${API_BASE}/api/shipments/${id}`, {
    headers: authHeaders(token),
  });
  if (!response.ok) throw new Error('Shipment not found.');
  return response.json();
}

/**
 * Create a new shipment.
 * @param {string} token
 * @param {object} shipmentData
 */
export async function createShipment(token, shipmentData) {
  const response = await fetch(`${API_BASE}/api/shipments`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(shipmentData),
  });
  if (!response.ok) throw new Error('Failed to create shipment.');
  return response.json();
}

/**
 * Fetch delivery exceptions from backend.
 * @param {string} token
 * @param {string} status - 'Open' | 'Resolved' | 'Escalated' | null
 */
export async function getExceptions(token, status = null) {
  const url = status
    ? `${API_BASE}/api/exceptions?status=${encodeURIComponent(status)}`
    : `${API_BASE}/api/exceptions`;
  const response = await fetch(url, {
    headers: authHeaders(token),
  });
  if (!response.ok) throw new Error('Failed to fetch exceptions.');
  return response.json();
}

/**
 * Resolve an exception by ID in MySQL with optional customer details.
 * @param {string} token
 * @param {number} exceptionId
 * @param {object} resolutionDetails
 */
export async function resolveException(token, exceptionId, resolutionDetails = {}) {
  const response = await fetch(`${API_BASE}/api/exceptions/${exceptionId}/resolve`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(resolutionDetails),
  });
  if (!response.ok) throw new Error('Failed to resolve exception.');
  return response.json();
}

/**
 * Reassign an exception shipment to another route in MySQL.
 * @param {string} token
 * @param {number} exceptionId
 * @param {string} targetRoute
 */
export async function reassignException(token, exceptionId, targetRoute = 'Terminal 4 · R-099 Standby', routeId = null) {
  const response = await fetch(`${API_BASE}/api/exceptions/${exceptionId}/reassign`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ targetRoute, routeId }),
  });
  if (!response.ok) throw new Error('Failed to reassign exception.');
  return response.json();
}

/**
 * Record Smart Link dispatch in backend and notify the assigned route driver.
 * @param {string} token
 * @param {number} exceptionId
 * @param {string} channel
 */
export async function notifyExceptionSmartLink(token, exceptionId, channel = 'Smart Link SMS') {
  const response = await fetch(`${API_BASE}/api/exceptions/${exceptionId}/notify-smart-link`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ channel }),
  });
  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.message || 'Failed to notify driver of Smart Link.');
  }
  return response.json();
}

/**
 * Send real Smart Link notification email to the customer via backend SMTP.
 * @param {string} token
 * @param {number} exceptionId
 * @param {object} payload - { recipientEmail, smartLinkUrl }
 */
export async function sendExceptionEmail(token, exceptionId, payload = {}) {
  const response = await fetch(`${API_BASE}/api/exceptions/${exceptionId}/send-email`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errorBody = await response.json().catch(() => ({}));
    throw new Error(errorBody.message || 'Failed to dispatch email.');
  }
  return response.json();
}

/**
 * Commit counterfactual route simulation and push to driver app.
 * @param {string} token
 * @param {object} payload
 */
export async function commitRouteDispatch(token, payload) {
  const response = await fetch(`${API_BASE}/api/shipments/routes/commit-dispatch`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error('Failed to commit route dispatch.');
  return response.json();
}

/**
 * Fetch delivery risk prediction from the Python ML service (via backend proxy).
 * @param {string} token
 * @param {number} shipmentId
 */
export async function getDeliveryRiskPrediction(token, shipmentId) {
  const response = await fetch(`${API_BASE}/api/predictions/${shipmentId}`, {
    headers: authHeaders(token),
  });
  if (!response.ok) throw new Error('Prediction service unavailable.');
  return response.json(); // { shipmentId, riskScore, riskLevel, factors }
}

/**
 * Fetch live Delivery Cost Intelligence & ROI metrics from MySQL.
 * @param {string} token
 * @param {string} period - '30d' | 'quarter' | 'ytd' | 'all'
 */
export async function getAnalyticsRoi(token, period = '30d') {
  const response = await fetch(`${API_BASE}/api/analytics/roi?period=${encodeURIComponent(period)}`, {
    headers: authHeaders(token),
  });
  if (!response.ok) throw new Error('Failed to load ROI analytics.');
  return response.json();
}

/**
 * Download Executive ROI & Cost Intelligence CSV report from backend.
 * @param {string} token
 * @param {string} period
 */
export async function exportAnalyticsReport(token, period = '30d') {
  const response = await fetch(`${API_BASE}/api/analytics/export?period=${encodeURIComponent(period)}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) throw new Error('Failed to export ROI report.');
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nexlogix-roi-report-${period}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

/**
 * Fetch all hubs from MySQL.
 * @param {string} token
 */
export async function getHubs(token) {
  const response = await fetch(`${API_BASE}/api/hubs`, {
    headers: authHeaders(token),
  });
  if (!response.ok) throw new Error('Failed to fetch hubs.');
  return response.json();
}

/**
 * Fetch live hub-specific telematics, heatmap, and delay feed from MySQL.
 * @param {string} token
 * @param {number|null} hubId
 */
export async function getHubTelematics(token, hubId = null) {
  const url = hubId && hubId > 0
    ? `${API_BASE}/api/hubs/telematics?hubId=${encodeURIComponent(hubId)}`
    : `${API_BASE}/api/hubs/telematics`;
  const response = await fetch(url, {
    headers: authHeaders(token),
  });
  if (!response.ok) throw new Error('Failed to load hub telematics.');
  return response.json();
}

/**
 * Dispatch driver pre-alert and shift delivery windows (+45m) in MySQL.
 * @param {string} token
 * @param {number|null} hubId
 */
export async function preAlertHubDrivers(token, hubId = null) {
  const url = hubId && hubId > 0
    ? `${API_BASE}/api/hubs/pre-alert?hubId=${encodeURIComponent(hubId)}`
    : `${API_BASE}/api/hubs/pre-alert`;
  const response = await fetch(url, {
    method: 'POST',
    headers: authHeaders(token),
  });
  if (!response.ok) throw new Error('Failed to dispatch driver pre-alert.');
  return response.json();
}

/**
 * Reassign congested bay traffic to standby bay in MySQL.
 * @param {string} token
 * @param {number|null} hubId
 */
export async function reassignHubBay(token, hubId = null) {
  const url = hubId && hubId > 0
    ? `${API_BASE}/api/hubs/reassign-bay?hubId=${encodeURIComponent(hubId)}`
    : `${API_BASE}/api/hubs/reassign-bay`;
  const response = await fetch(url, {
    method: 'POST',
    headers: authHeaders(token),
  });
  if (!response.ok) throw new Error('Failed to reassign loading bay.');
  return response.json();
}

/**
 * Fix stuck parcel(s) in the scoped hub (standby bay reroute +45m pre-alert + ML re-score).
 * Pass shipmentId to resolve a single parcel, or omit it to fix all stuck parcels in the hub.
 * @param {string} token
 * @param {number|null} hubId
 * @param {number|null} shipmentId
 */
export async function fixHubBottleneck(token, hubId = null, shipmentId = null) {
  const params = new URLSearchParams();
  if (hubId && hubId > 0) params.set('hubId', hubId);
  if (shipmentId && shipmentId > 0) params.set('shipmentId', shipmentId);
  const qs = params.toString();
  const url = qs ? `${API_BASE}/api/hubs/fix-bottleneck?${qs}` : `${API_BASE}/api/hubs/fix-bottleneck`;
  const response = await fetch(url, {
    method: 'POST',
    headers: authHeaders(token),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Failed to fix hub bottleneck (HTTP ${response.status}).`);
  }
  return response.json();
}

/**
 * Fetch public Smart Link parcel & exception details by tracking number (no login required).
 * @param {string} trackingNumber
 */
export async function getSmartLinkDetails(trackingNumber) {
  const response = await fetch(
    `${API_BASE}/api/exceptions/portal/${encodeURIComponent(trackingNumber)}`
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Parcel tracking number not found.');
  }
  return response.json();
}

/**
 * Submit customer Smart Link resolution directly to MySQL (no login required).
 * @param {string} trackingNumber
 * @param {object} payload - { resolutionMethod, customerNote, newAddress }
 */
export async function submitSmartLinkResolution(trackingNumber, payload) {
  const response = await fetch(
    `${API_BASE}/api/exceptions/portal/${encodeURIComponent(trackingNumber)}/resolve`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to submit delivery update.');
  }
  return response.json();
}

/**
 * Trigger closed-loop ML model retraining from MySQL records.
 * @param {string} token
 */
export async function retrainMlModel(token) {
  const response = await fetch(`${API_BASE}/api/predictions/retrain`, {
    method: 'POST',
    headers: authHeaders(token),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || 'ML retraining failed.');
  }
  return response.json();
}

/**
 * Simulate counterfactual route interventions via the Python ML model.
 * @param {string} token
 * @param {object} payload - { routeCode, redirectLocker, shiftCommercial, smartLink, stopsCount }
 */
export async function simulateRouteRisk(token, payload) {
  const response = await fetch(`${API_BASE}/api/predictions/simulate`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error('ML route simulation unavailable.');
  return response.json();
}
