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
export async function reassignException(token, exceptionId, targetRoute = 'Terminal 4 · R-099 Standby') {
  const response = await fetch(`${API_BASE}/api/exceptions/${exceptionId}/reassign`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ targetRoute }),
  });
  if (!response.ok) throw new Error('Failed to reassign exception.');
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
