import nodemailer from 'nodemailer';

// Create a transporter if environment config is present; otherwise keep it null
let transporter = null;
try {
  if (process.env.SMTP_URL) {
    transporter = nodemailer.createTransport(process.env.SMTP_URL);
  } else if (process.env.EMAIL_HOST && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
    const port = Number(process.env.EMAIL_PORT || 587);
    const secure = String(process.env.EMAIL_SECURE || '').toLowerCase() === 'true' || port === 465;
    transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port,
      secure,
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
    });
  }
  if (transporter) {
    // Verify transporter in background; failure will just log and fallback to console link
    transporter.verify().then(()=>{
      try { console.log('[mailer] transport ready') } catch {}
    }).catch(err=>{
      try { console.warn('[mailer] transport verify failed, using console fallback:', err?.message || err) } catch {}
      transporter = null;
    });
  }
} catch (e) {
  try { console.warn('[mailer] init failed; using console fallback:', e?.message || e) } catch {}
  transporter = null;
}
export const sendVerificationEmail = async (to, token, otpCode = null) => {
  const base = process.env.CLIENT_URL || 'http://localhost:5176';
  const verifyUrl = `${base}/verify?token=${token}`;

  const otpSection = otpCode ? `
        <div style="margin: 30px 0; padding: 20px; background-color: #f9f9f9; border-radius: 8px; border: 2px dashed #6B4F4F;">
          <p style="margin: 0 0 10px; font-size: 14px; color: #555; font-weight: 600;">Or use this verification code:</p>
          <div style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #6B4F4F; font-family: 'Courier New', monospace;">
            ${otpCode}
          </div>
          <p style="margin: 10px 0 0; font-size: 12px; color: #999;">This code expires in 10 minutes</p>
        </div>
  ` : '';

  const html = `
  <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f4f4; padding: 30px;">
    <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 10px rgba(0,0,0,0.1); overflow: hidden;">
      
      <div style="background-color: #6B4F4F; color: #fff; text-align: center; padding: 25px;">
        <h1 style="margin: 0; font-size: 24px;">☕ Messiah Café</h1>
        <p style="margin: 5px 0 0;">Welcome to your new coffee experience</p>
      </div>

      <div style="padding: 30px; text-align: center;">
        <h2 style="color: #333;">Welcome to Messiah Café!</h2>
        <p style="color: #555; font-size: 16px; line-height: 1.6;">
          We're thrilled to have you join our community of coffee lovers.<br>
          Please verify your email address to activate your account.
        </p>

        <a href="${verifyUrl}" 
           style="display: inline-block; margin-top: 20px; padding: 12px 25px; background-color: #6B4F4F; color: #fff; 
                  text-decoration: none; border-radius: 8px; font-size: 16px;">
          Verify My Email
        </a>

        ${otpSection}

        <p style="margin-top: 25px; font-size: 14px; color: #999;">
          If the button above doesn't work, copy and paste the link below into your browser:
        </p>
        <p style="word-break: break-all; color: #6B4F4F; font-size: 14px;">
          ${verifyUrl}
        </p>
      </div>

      <div style="background-color: #f9f9f9; text-align: center; padding: 15px; font-size: 13px; color: #aaa;">
        <p style="margin: 0;">© ${new Date().getFullYear()} Messiah Café. All rights reserved.</p>
      </div>
    </div>
  </div>
  `;

  if (!transporter) {
    try { console.warn('[mailer] No transporter; skipping email to', to, '→', verifyUrl) } catch {}
    return { success: false, error: 'Email service not configured' };
  }

  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
      to,
      subject: 'Verify your Messiah Café account',
      html
    });
    return { success: true };
  } catch (e) {
    const errorMsg = e?.code || e?.message || 'Unknown error';
    try { console.error('[mailer] Email send failed:', errorMsg, e) } catch {}
    try { console.log('[mailer] Verification link (dev):', verifyUrl) } catch {}
    return { success: false, error: errorMsg };
  }
};

export const sendPasswordChangeEmail = async (to, userName) => {
  const html = `
  <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f4f4; padding: 30px;">
    <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 10px rgba(0,0,0,0.1); overflow: hidden;">
      
      <div style="background-color: #6B4F4F; color: #fff; text-align: center; padding: 25px;">
        <h1 style="margin: 0; font-size: 24px;">☕ Messiah Café</h1>
        <p style="margin: 5px 0 0;">Security Notification</p>
      </div>

      <div style="padding: 30px; text-align: center;">
        <h2 style="color: #333;">Password Changed</h2>
        <p style="color: #555; font-size: 16px; line-height: 1.6;">
          Hello ${userName || 'there'},<br><br>
          Your password has been successfully changed.
        </p>

        <div style="margin: 30px 0; padding: 20px; background-color: #fff3cd; border-radius: 8px; border: 2px solid #ffc107;">
          <p style="margin: 0; font-size: 14px; color: #856404; font-weight: 600;">
            ⚠️ If you did not make this change, please contact us immediately.
          </p>
        </div>

        <p style="margin-top: 20px; font-size: 14px; color: #999;">
          This is an automated security notification from Messiah Café.<br>
          If you have any concerns, please contact our support team.
        </p>
      </div>

      <div style="background-color: #f9f9f9; text-align: center; padding: 15px; font-size: 13px; color: #aaa;">
        <p style="margin: 0;">© ${new Date().getFullYear()} Messiah Café. All rights reserved.</p>
      </div>
    </div>
  </div>
  `;

  if (!transporter) {
    try { console.warn('[mailer] No transporter; skipping password change email to', to) } catch {}
    return { success: false, error: 'Email service not configured' };
  }

  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
      to,
      subject: 'Password Changed - Messiah Café',
      html
    });
    return { success: true };
  } catch (e) {
    const errorMsg = e?.code || e?.message || 'Unknown error';
    try { console.error('[mailer] Password change email send failed:', errorMsg, e) } catch {}
    return { success: false, error: errorMsg };
  }
};

export const sendOTPEmail = async (to, otpCode) => {
  const html = `
  <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f4f4; padding: 30px;">
    <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 10px rgba(0,0,0,0.1); overflow: hidden;">
      
      <div style="background-color: #6B4F4F; color: #fff; text-align: center; padding: 25px;">
        <h1 style="margin: 0; font-size: 24px;">☕ Messiah Café</h1>
        <p style="margin: 5px 0 0;">Welcome to your new coffee experience</p>
      </div>

      <div style="padding: 30px; text-align: center;">
        <h2 style="color: #333;">Verify Your Account</h2>
        <p style="color: #555; font-size: 16px; line-height: 1.6;">
          Thank you for registering with Messiah Café!<br>
          Please use the verification code below to activate your account.
        </p>

        <div style="margin: 30px 0; padding: 20px; background-color: #f9f9f9; border-radius: 8px; border: 2px dashed #6B4F4F;">
          <div style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #6B4F4F; font-family: 'Courier New', monospace;">
            ${otpCode}
          </div>
        </div>

        <p style="margin-top: 20px; font-size: 14px; color: #999;">
          This code will expire in 10 minutes.<br>
          If you didn't request this code, please ignore this email.
        </p>
      </div>

      <div style="background-color: #f9f9f9; text-align: center; padding: 15px; font-size: 13px; color: #aaa;">
        <p style="margin: 0;">© ${new Date().getFullYear()} Messiah Café. All rights reserved.</p>
      </div>
    </div>
  </div>
  `;

  if (!transporter) {
    try { console.warn('[mailer] No transporter; skipping OTP email to', to) } catch {}
    try { console.log('[mailer] OTP Code (dev):', otpCode) } catch {}
    return { success: false, error: 'Email service not configured', otpCode };
  }

  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
      to,
      subject: 'Your Messiah Café Verification Code',
      html
    });
    return { success: true, otpCode };
  } catch (e) {
    const errorMsg = e?.code || e?.message || 'Unknown error';
    try { console.error('[mailer] OTP email send failed:', errorMsg, e) } catch {}
    try { console.log('[mailer] OTP Code (dev):', otpCode) } catch {}
    return { success: false, error: errorMsg, otpCode };
  }
};
