/**
 * What happens to a card payment in AI Bank, after its TransactionServiceImpl:
 * the same checks, in the same order, with the same words. The cards and the
 * payments are made up and kept in the browser.
 */
const MINUTE = 60000;
const FOREIGN = "Foreign transaction detected";
const LARGE = "Transaction amount exceeds ₹50,000";
const FAST = "Multiple transactions within 1 minute";
const RISK = { [LARGE]: 90, [FOREIGN]: 75, [FAST]: 85 };

export const CARDS = [
  { id: 12, name: "Your card", user: 7, status: "ACTIVE", limit: 200000, outstanding: 20000 },
  { id: 31, name: "Someone else's", user: 9, status: "ACTIVE", limit: 100000, outstanding: 0 },
  { id: 15, name: "A blocked one", user: 7, status: "BLOCKED", limit: 100000, outstanding: 5000 },
];
export const AMOUNTS = [1200, 64000, 250000];
export const COUNTRIES = ["India", "France"];
const ME = 7;

/** What the service looks at. The first four can turn a payment down, the others only raise an alert. */
export const CHECKS = ["Card found", "It is yours", "Card is active", "Enough credit", "Under ₹50,000", "In India", "Not too fast"];

export const rupees = (amount) => `₹${amount.toLocaleString("en-IN")}`;

export function createBank() {
  const cards = new Map(CARDS.map((card) => [card.id, { ...card }]));
  const payments = [];
  let nextId = 101;

  return {
    get count() {
      return payments.length;
    },
    /** @returns how it went: the check that turned it down, or the one that raised an alert, 0 for none */
    pay({ cardId, amount, country }) {
      const card = cards.get(cardId);
      const refuse = (stop, code, message) => ({ stop, code, message, flag: 0, payment: null });
      if (card.user !== ME) return refuse(2, 403, "This card does not belong to you");
      if (card.status !== "ACTIVE") return refuse(3, 403, "Card is blocked");
      if (amount > card.limit - card.outstanding) return refuse(4, 400, "Insufficient available credit");

      const recent = payments.filter((payment) => payment.cardId === cardId && Date.now() - payment.at < MINUTE).length;
      const reason = amount >= 50000 ? LARGE : country !== "India" ? FOREIGN : recent >= 3 ? FAST : null;
      card.outstanding += amount;
      const payment = {
        id: nextId,
        cardId,
        amount,
        country,
        status: reason ? "FRAUD_DETECTED" : "SUCCESS",
        reason,
        risk: RISK[reason],
        left: card.limit - card.outstanding,
        at: Date.now(),
      };
      nextId += 1;
      payments.push(payment);
      return { stop: 0, code: 200, message: "", flag: reason ? [LARGE, FOREIGN, FAST].indexOf(reason) + 5 : 0, payment };
    },
  };
}
