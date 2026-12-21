// Dashboard login check. Accounts are invite only (Netlify Identity), the same ones that open /admin/.
// Asks Netlify Identity who the login token belongs to; returns null for anyone not signed in.
export async function dashboardUser(req) {
  const auth = req.headers.get("authorization") || "";
  if (!/^Bearer \S+$/.test(auth) || !process.env.URL) return null;
  const base = process.env.URL + "/.netlify/identity";
  try {
    const [user, conf] = await Promise.all([
      fetch(base + "/user", { headers: { authorization: auth } }),
      fetch(base + "/settings"),
    ]);
    if (!user.ok || !conf.ok) return null;
    // If sign-ups were ever opened to the public, a login would no longer mean "on the team".
    if ((await conf.json()).disable_signup !== true) { console.error("[payments locked: Identity registration must be invite only]"); return null; }
    const u = await user.json();
    return u.email ? { email: u.email } : null;
  } catch (err) { console.error("[login check failed]", err); return null; }
}
