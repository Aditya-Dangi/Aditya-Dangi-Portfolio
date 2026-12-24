const FORM = "contact";
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Send a letter from the contact form through Netlify Forms, which emails it
 * on. Netlify learns the form's fields from the hidden copy in
 * public/index.html, so keep the two in step. It answers 404 while the form is
 * not switched on, which counts as a failure here.
 *
 * @param {{name: string, email: string, topic: string, message: string}} letter
 * @returns {Promise<{isTest: boolean}>}
 */
export async function sendMessage({ trap = "", ...letter }) {
  // The local server has nowhere to send to; the form says so when it is done.
  if (process.env.NODE_ENV === "development") {
    await wait(600);
    return { isTest: true };
  }
  const response = await fetch("/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      "form-name": FORM,
      subject: `Portfolio: ${letter.name} wrote about ${letter.topic}`,
      "bot-field": trap,
      ...letter,
    }).toString(),
  });
  if (!response.ok) throw new Error(`The form answered ${response.status}`);
  return { isTest: false };
}

export default sendMessage;
