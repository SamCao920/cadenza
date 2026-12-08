export function cookieValue(request, name) {
  const cookies = (request.headers.get('Cookie') || '').split(';').map(c => c.trim());
  return cookies.find(c => c.startsWith(name + '='))?.slice(name.length + 1);
}

export async function digest(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

export async function currentAccount(request, db) {
  const token = cookieValue(request, '__Host-cadenza');
  if (!token) return null;
  return db.prepare(`SELECT a.id, a.handle FROM sessions s JOIN accounts a ON a.id=s.account_id
    WHERE digest=? AND expires>?`).bind(await digest(token), Date.now()).first();
}
