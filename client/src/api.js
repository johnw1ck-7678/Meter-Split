async function request(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

export const api = {
  createRoom: (body) => request('/rooms', { method: 'POST', body }),
  getRoom: (code) => request(`/rooms/${code}`),
  addBill: (code, body) => request(`/rooms/${code}/bills`, { method: 'POST', body }),
  getBill: (code, id) => request(`/rooms/${code}/bills/${id}`),
  saveBill: (code, id, body) => request(`/rooms/${code}/bills/${id}`, { method: 'PUT', body }),
  setPayment: (code, id, rid, body) =>
    request(`/rooms/${code}/bills/${id}/roommates/${rid}/payment`, { method: 'PATCH', body }),
};
