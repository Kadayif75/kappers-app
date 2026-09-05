'use server'
import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function sendBookingConfirmation({
  to,
  customerName,
  serviceName,
  employeeName,
  bookingTime,
  bookingId,
  notes      
}: {
  to: string;
  customerName: string;
  serviceName: string;
  employeeName: string;
  bookingTime: string;
  bookingId: string;
  notes?: string; 
}) {
  try {
    const dateObj = new Date(bookingTime);
    const datum = dateObj.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
    const tijd = dateObj.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });

    const cancelUrl = `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/cancel-booking/${bookingId}`;

    // Optionele opmerking (zonder extra stippellijnen)
    const notesHtml = notes && notes.trim() !== '' 
      ? `
        <div class="detail-item" style="padding-top: 15px; flex-direction: column; align-items: flex-start; border: none; margin-bottom: 0; padding-bottom: 0;">
          <span class="detail-label" style="display:block; margin-bottom: 4px;">Jouw opmerking</span>
          <span class="detail-value" style="text-align: left; font-size: 13px; font-style: italic; color: #475569; display:block; width: 100%; font-weight: normal;">${notes}</span>
        </div>
      `
      : '';

    const fromEmail = process.env.RESEND_FROM_EMAIL || 'barbr.pw <noreply@barbr.pw>';

    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: [to],
      subject: `Bevestiging: Je afspraak bij de Salon`,
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <style>
              .container { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #1a1a1a; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #f0f0f0; border-radius: 12px; }
              .header { text-align: center; padding-bottom: 20px; border-bottom: 2px solid #000; }
              .header h1 { text-transform: uppercase; font-style: italic; font-weight: 900; letter-spacing: -1px; margin: 0; font-size: 32px; }
              .content { padding: 30px 0; }
              .greeting { font-size: 24px; font-weight: bold; margin-bottom: 10px; }
              .details-box { background-color: #f8fafc; padding: 25px; border-radius: 16px; margin: 20px 0; }
              .detail-item { margin-bottom: 15px; display: flex; justify-content: space-between; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; }
              .detail-label { font-size: 10px; font-weight: 900; text-transform: uppercase; color: #94a3b8; letter-spacing: 1px; }
              .detail-value { font-weight: bold; font-size: 16px; text-align: right; }
              .footer { text-align: center; font-size: 12px; color: #94a3b8; padding-top: 20px; }
              .cancel-button { 
                display: inline-block; 
                background-color: #000; 
                color: #fff !important; 
                padding: 15px 30px; 
                border-radius: 50px; 
                text-decoration: none; 
                font-weight: 900; 
                text-transform: uppercase; 
                font-size: 11px; 
                letter-spacing: 1px;
                font-style: italic;
                margin-top: 15px;
              }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h1>MUSTI SALON</h1>
              </div>
              <div class="content">
                <div class="greeting">Hoi ${customerName}! 👋</div>
                <p>Je bent helemaal ingepland. We hebben een stoel voor je klaargezet.</p>
                
                <div class="details-box">
                  <div class="detail-item">
                    <span class="detail-label">Wat</span>
                    <span class="detail-value">${serviceName}</span>
                  </div>
                  <div class="detail-item">
                    <span class="detail-label">Wie</span>
                    <span class="detail-value">${employeeName}</span>
                  </div>
                  <div class="detail-item">
                    <span class="detail-label">Datum</span>
                    <span class="detail-value">${datum}</span>
                  </div>
                  
                  <div class="detail-item">
                    <span class="detail-label">Tijd</span>
                    <span class="detail-value" style="font-size: 24px; color: #000;">${tijd}</span>
                  </div>
                  
                  ${notesHtml}
                </div>

                <div style="text-align: center; margin-top: 30px; padding-top: 10px;">
                    <p style="font-size: 11px; font-weight: 900; color: #94a3b8; text-transform: uppercase; margin: 0 0 5px 0;">Plannen gewijzigd?</p>
                    <a href="${cancelUrl}" class="cancel-button">Annuleer Afspraak</a>
                </div>
              </div>
              <div class="footer">
                &copy; 2026 Musti Salon | Jouw straat 123, Stad
              </div>
            </div>
          </body>
        </html>
      `
    });

    if (error) return { success: false, error };
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err };
  }
}