/**
 * adminDriverService.js
 * Admin / Operator API client for managing fleet drivers, route assignments, and dispatch changes.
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

export async function getAdminDrivers(token) {
  const response = await fetch(`${API_BASE}/api/admin/drivers`, {
    headers: authHeaders(token),
  });
  if (!response.ok) throw new Error(await parseError(response, 'Failed to fetch fleet drivers.'));
  return response.json();
}

export async function createAdminDriver(token, payload) {
  const response = await fetch(`${API_BASE}/api/admin/drivers`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(await parseError(response, 'Failed to create driver.'));
  return response.json();
}

export async function updateAdminDriver(token, driverId, payload) {
  const response = await fetch(`${API_BASE}/api/admin/drivers/${driverId}`, {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(await parseError(response, 'Failed to update driver.'));
  return response.json();
}

export async function deleteAdminDriver(token, driverId) {
  const response = await fetch(`${API_BASE}/api/admin/drivers/${driverId}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  if (!response.ok) throw new Error(await parseError(response, 'Failed to delete driver.'));
  return response.json();
}

export async function assignRouteToDriver(token, driverId, routeId) {
  const response = await fetch(`${API_BASE}/api/admin/drivers/${driverId}/assign-route`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ routeId }),
  });
  if (!response.ok) throw new Error(await parseError(response, 'Failed to assign route.'));
  return response.json();
}

export async function unassignRouteFromDriver(token, driverId, routeId) {
  const response = await fetch(`${API_BASE}/api/admin/drivers/${driverId}/routes/${routeId}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  if (!response.ok) throw new Error(await parseError(response, 'Failed to unassign route.'));
  return response.json();
}

export async function dispatchChangeToDriver(token, driverId, payload) {
  const response = await fetch(`${API_BASE}/api/admin/drivers/${driverId}/dispatch-change`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(await parseError(response, 'Failed to send route change.'));
  return response.json();
}
