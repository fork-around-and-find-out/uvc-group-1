import { formatDate } from './DeliveryService.js';

// GIFTS-4-U's own inbox for alerts about B2B orders (NFR1)
const STAFF_EMAIL = process.env.STAFF_EMAIL || 'hello@gifts-4-u.com';

export interface Email {
  to: string;
  subject: string;
  text: string;
}

export class NotificationService {
  // No mail transport is installed yet, so emails are written to the server log.
  // Replace this body to really send them, and catch its errors so a failed email doesn't fail the request.
  async send(email: Email) {
    console.log(`[email] To: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n`);
  }

  // FR21: tell the customer why their order is late and when it will arrive now
  async sendDelay(
    customer: { username: string; email: string },
    orderId: number,
    reason: string,
    newDate: Date,
    oldDate: Date,
  ) {
    await this.send({
      to: customer.email,
      subject: `Your GIFTS-4-U order #${orderId} is delayed`,
      text: [
        `Hello ${customer.username},`,
        '',
        `Your order #${orderId} is taking a little longer than planned.`,
        `Reason: ${reason}`,
        `It is now expected on ${formatDate(newDate)}, instead of ${formatDate(oldDate)}.`,
        '',
        'We are sorry for the wait.',
        'GIFTS-4-U',
      ].join('\n'),
    });
  }

  // Reports on B2B orders are priority: GIFTS-4-U is alerted by email straight away (NFR1)
  async sendPriorityReport(
    order: { id: number; customer: { username: string } },
    sku: string,
    defect: string,
    details: string | null | undefined,
  ) {
    await this.send({
      to: STAFF_EMAIL,
      subject: `Priority: B2B order #${order.id} reported as "${defect}"`,
      text: [
        `${order.customer.username} (Business account) reported ${sku} on order #${order.id} as "${defect}".`,
        `Details: ${details ?? 'none given'}`,
      ].join('\n'),
    });
  }
}

export const notificationService = new NotificationService();
