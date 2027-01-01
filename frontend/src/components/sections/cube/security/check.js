/**
 * The way AI Bank checks a request, step by step and in the same order. The
 * token is really signed and really checked, with a key made for this visit.
 */
const encoder = new TextEncoder();
const toText = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const encode = (text) => toText(encoder.encode(text));
const HEADER = encode('{"alg":"HS256"}');
const HOUR = 3600;

/** Lowest first. In AI Bank a super admin may do all that an admin may. */
export const ROLES = { CUSTOMER: "Customer", ADMIN: "Admin", SUPER_ADMIN: "Super admin" };
export const rankOf = (role) => Object.keys(ROLES).indexOf(role) + 1;

export const PEOPLE = [
  { name: "A customer", email: "customer@example.com", role: "CUSTOMER" },
  { name: "An admin", email: "admin@example.com", role: "ADMIN" },
  { name: "A super admin", email: "owner@example.com", role: "SUPER_ADMIN" },
];

export const REQUESTS = [
  {
    name: "See my transactions",
    call: "GET /api/transactions/my-transactions",
    needs: 1,
    rule: "Anyone who is signed in may do this.",
    reply: "Only the transactions of this account come back.",
  },
  {
    name: "Approve a payment",
    call: "PUT /api/fraud-alerts/7/approve",
    needs: 2,
    rule: "Only an admin may do this.",
    reply: "The payment goes through, and the customer is told.",
  },
  {
    name: "Invite an admin",
    call: "POST /api/admin/access-requests/invites",
    needs: 3,
    rule: "Only a super admin may do this.",
    reply: "The invitation is made.",
  },
];

const readToken = (payload) => {
  try {
    return JSON.parse(payload) ?? {};
  } catch {
    return {};
  }
};

export async function createServer() {
  const { subtle } = crypto;
  const key = await subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  const signed = (payload) => encoder.encode(`${HEADER}.${encode(payload)}`);

  return {
    /** Signs someone in. An old token was signed just as well, but 26 hours ago. */
    async issue({ email, role }, isOld) {
      const since = Math.floor(Date.now() / 1000) - (isOld ? 26 * HOUR : 0);
      const payload = JSON.stringify({ sub: email, role, iat: since, exp: since + 24 * HOUR });
      const signature = new Uint8Array(await subtle.sign("HMAC", key, signed(payload)));
      return { payload, signature, text: toText(signature) };
    },
    fits: ({ payload, signature }) => subtle.verify("HMAC", key, signature, signed(payload)),
  };
}

/** The token as it travels: three parts with dots between them. */
export const partsOf = ({ payload, text }) => [HEADER, encode(payload), text];

/**
 * @param {object} asked
 * @param {{ payload: string }} asked.token
 * @param {boolean} asked.fits whether its signature does
 * @param {string | null} asked.saved the role the database has for this account, null without an account
 * @param {(typeof REQUESTS)[number]} asked.request
 * @returns {{ stop: number, code: string, message: string, steps: string[] }} `stop` is the gate it ends at, 0 for none
 */
export function check({ token, fits, saved, request }) {
  const refused = (stop, code, message, ...steps) => ({ stop, code, message, steps });
  const { role, exp } = readToken(token.payload);
  if (!fits) {
    return refused(1, "401 Unauthorized", "Invalid or expired token", "The token was changed after it was signed.");
  }
  if (exp * 1000 < Date.now()) {
    return refused(1, "401 Unauthorized", "Invalid or expired token", "The signature fits, but it ran out two hours ago.");
  }
  const signature = "The signature fits, and it has not run out.";
  if (!saved) return refused(2, "401 Unauthorized", "Account no longer exists", signature, "The token is fine, but the account is gone.");
  const account =
    role === saved
      ? `The database says: ${ROLES[saved]}.`
      : `The database says: ${ROLES[saved]}. That counts, not the token.`;
  if (rankOf(saved) < request.needs) {
    return refused(3, "403 Forbidden", "You do not have permission to perform this action", signature, account, request.rule);
  }
  return { stop: 0, code: "200 OK", message: request.reply, steps: [signature, account, request.rule] };
}
