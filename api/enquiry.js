const recipient = 'fudge@frequencydigital.group';
const reasons = new Set(['Business', 'Press', 'Media', 'Music', 'Collaborations', 'General']);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') || '')) {
    return Response.json({ error: 'Expected JSON.' }, { status: 415 });
  }

  const body = await request.text();
  if (body.length > 32000) {
    return Response.json({ error: 'Message is too long.' }, { status: 413 });
  }

  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return Response.json({ error: 'Invalid submission.' }, { status: 400 });
  }

  const read = key => typeof data?.[key] === 'string' ? data[key].trim() : '';
  const name = read('name');
  const email = read('email');
  const reason = read('reason');
  const message = read('message');
  if (!name || name.length > 120 || email.length > 254 ||
      !emailPattern.test(email) || !reasons.has(reason) ||
      message.length < 12 || message.length > 5000) {
    return Response.json({ error: 'Please check the form details and try again.' }, { status: 400 });
  }

  const { RESEND_API_KEY, ENQUIRY_FROM_EMAIL } = process.env;
  if (!RESEND_API_KEY || !ENQUIRY_FROM_EMAIL) {
    return Response.json({ error: 'Direct email delivery is unavailable.' }, { status: 503 });
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + RESEND_API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: ENQUIRY_FROM_EMAIL,
        to: [recipient],
        reply_to: email,
        subject: 'Website enquiry: ' + reason,
        text: ['Name: ' + name, 'Email: ' + email, 'Reason: ' + reason, '', message].join('\n')
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (response.ok && (await response.json()).id) return Response.json({ sent: true });
  } catch {
    // Keep provider and network details out of the response.
  }

  return Response.json({ error: 'Email delivery failed. Please try again.' }, { status: 502 });
}
