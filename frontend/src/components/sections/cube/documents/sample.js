/**
 * A made-up document for three of the rooms: one cuts it into passages, one
 * checks quotes from it, and one follows answers back to it.
 */
const HEADER = { type: "header", text: "Tenancy agreement. A made-up sample." };
const page = (number, blocks) => [HEADER, ...blocks, { type: "footer", text: `Page ${number} of 3` }];

export const SAMPLE = [
  page(1, [
    { type: "heading", level: 1, text: "Tenancy agreement" },
    { type: "heading", level: 2, text: "The flat" },
    {
      type: "paragraph",
      text: "This agreement is between the landlord, Maria Keller, and the tenant, Jonas Brandt. It covers the flat on the second floor of 14 Mill Street, with its cellar and one parking space, and starts on 1 March. Both sides have read it and signed the last page.",
    },
    { type: "heading", level: 2, text: "Rent" },
    {
      type: "paragraph",
      text: "The tenant must pay 900 euros on the first day of each month. A payment that arrives more than five days late costs an extra 20 euros. The landlord may raise the rent once a year, and has to say so in writing two months before.",
    },
    { type: "heading", level: 2, text: "Deposit" },
    {
      type: "paragraph",
      text: "Before moving in, the tenant pays a deposit of 1,800 euros. The landlord keeps it in a separate account. It is paid back within 30 days after the keys are returned, unless something in the flat is broken.",
    },
  ]),
  page(2, [
    { type: "heading", level: 2, text: "Pets" },
    {
      type: "paragraph",
      text: "The tenant may keep a cat or a small dog. Any other animal needs the written consent of the landlord.",
    },
    { type: "heading", level: 2, text: "Repairs" },
    {
      type: "paragraph",
      text: "The landlord pays for repairs to the heating, the water pipes and the windows. The tenant must report damage within three days of finding it.",
    },
    {
      type: "paragraph",
      text: "Small repairs of up to 75 euros are paid by the tenant. This is limited to 200 euros in any one year.",
    },
    { type: "heading", level: 2, text: "House rules" },
    { type: "list", text: "No loud music after ten in the evening." },
    { type: "list", text: "Bicycles go in the cellar, not in the hall." },
    { type: "list", text: "Each flat cleans the stairs in turn, one week at a time." },
  ]),
  page(3, [
    { type: "heading", level: 2, text: "Moving out" },
    {
      type: "paragraph",
      text: "The tenant must give 60 days notice in writing before leaving the flat. The landlord must give 90 days notice, and may only end the agreement for a good reason.",
    },
    {
      type: "paragraph",
      text: "On the last day the flat is handed back clean, empty and with all of its keys. The walls do not have to be painted. Both sides walk through the rooms together and write down what they find.",
    },
    { type: "heading", level: 2, text: "Changes" },
    { type: "paragraph", text: "A change to this agreement is only valid in writing, and with both signatures." },
  ]),
];

/** What makes up a page that someone has typed, told apart by the text alone. */
export function readBlocks(text) {
  const blocks = [];
  text.split(/\n\s*\n|\n(?=\s*[-*•]\s)/).forEach((piece) => {
    const clean = piece.replace(/\s+/g, " ").trim();
    if (!clean) return;
    if (/^[-*•]\s/.test(clean)) blocks.push({ type: "list", text: clean.slice(2).trim() });
    else if (/^(page\s*)?\d{1,4}(\s*(of|\/)\s*\d{1,4})?$/i.test(clean)) blocks.push({ type: "footer", text: clean });
    else if (clean.length < 60 && !/[.,;:!?]$/.test(clean)) blocks.push({ type: "heading", level: blocks.length ? 2 : 1, text: clean });
    else blocks.push({ type: "paragraph", text: clean });
  });
  return blocks;
}
