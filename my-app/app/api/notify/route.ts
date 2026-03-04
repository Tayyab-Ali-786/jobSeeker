import { NextResponse } from 'next/server';
import twilio from 'twilio';

// Twilio Client
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const client = accountSid && authToken ? twilio(accountSid, authToken) : null;

export async function POST(req: Request) {
  try {
    const { title, company, draft } = await req.json();

    if (!accountSid || !authToken) {
      return NextResponse.json(
        { error: 'Twilio credentials not configured' },
        { status: 500 }
      );
    }

    if (!draft) {
      return NextResponse.json(
        { error: 'Draft proposal content is required' },
        { status: 400 }
      );
    }

    const messageBody = `*New Lead: ${title} @ ${company}*\n\nDraft Proposal:\n${draft}`;

    // Formatting for WhatsApp API
    const message = await client!.messages.create({
      body: messageBody,
      from: `whatsapp:${process.env.TWILIO_WHATSAPP_NUMBER}`,
      to: `whatsapp:${process.env.PERSONAL_WHATSAPP_NUMBER}`
    });

    return NextResponse.json({ success: true, messageId: message.sid });
  } catch (error: unknown) {
    console.error('Twilio Error:', error);
    const message = error instanceof Error ? error.message : 'Failed to send WhatsApp message';
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
