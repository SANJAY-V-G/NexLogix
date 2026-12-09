/**
 * driverService.js
 * Handles all Driver Portal API calls to the ASP.NET Core backend.
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

function authHeaders(token) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function parseError(response, fallback) {
  const body = await response.json().catch(() => ({}));
  return body.message || fallback;
}

/**
 * Fetch assigned routes, ordered stops, and assigned changes for the logged-in driver.
 * @param {string} token
 * @param {number|null} routeId
 */
export async function getDriverDashboard(token, routeId = null) {
  const url = routeId
    ? `${API_BASE}/api/driver/dashboard?routeId=${encodeURIComponent(routeId)}`
    : `${API_BASE}/api/driver/dashboard`;
  const response = await fetch(url, {
    headers: authHeaders(token),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Failed to load driver dashboard.'));
  }
  return response.json();
}

/**
 * Acknowledge a single route or shipment change assigned to the driver.
 * @param {string} token
 * @param {number} changeId
 */
export async function acknowledgeDriverChange(token, changeId) {
  const response = await fetch(`${API_BASE}/api/driver/changes/${changeId}/acknowledge`, {
    method: 'POST',
    headers: authHeaders(token),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Failed to acknowledge change.'));
  }
  return response.json();
}

/**
 * Acknowledge all unread changes assigned to the driver.
 * @param {string} token
 */
export async function acknowledgeAllDriverChanges(token) {
  const response = await fetch(`${API_BASE}/api/driver/changes/acknowledge-all`, {
    method: 'POST',
    headers: authHeaders(token),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Failed to acknowledge changes.'));
  }
  return response.json();
}

/**
 * Update the status of an assigned route ('Active' | 'In Progress' | 'Completed' | 'Delayed').
 * @param {string} token
 * @param {number} routeId
 * @param {string} status
 */
export async function updateDriverRouteStatus(token, routeId, status) {
  const response = await fetch(`${API_BASE}/api/driver/routes/${routeId}/status`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ status }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Failed to update route status.'));
  }
  return response.json();
}

/**
 * Mark an assigned shipment stop as Delivered.
 * @param {string} token
 * @param {number} shipmentId
 * @param {string} [deliveryNote]
 */
export async function markStopDelivered(token, shipmentId, deliveryNote = '') {
  const response = await fetch(`${API_BASE}/api/driver/stops/${shipmentId}/deliver`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ deliveryNote }),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Failed to mark stop as delivered.'));
  }
  return response.json();
}

/**
 * Report a field exception for an assigned shipment stop.
 * @param {string} token
 * @param {number} shipmentId
 * @param {{ exceptionType: string, description?: string }} payload
 */
export async function reportStopException(token, shipmentId, payload) {
  const response = await fetch(`${API_BASE}/api/driver/stops/${shipmentId}/report-exception`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await parseError(response, 'Failed to report stop exception.'));
  }
  return response.json();
}
