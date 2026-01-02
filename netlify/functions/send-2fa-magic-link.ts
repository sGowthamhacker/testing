console.log("--- Loading send-2fa-magic-link function module ---");

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import admin from 'firebase-admin';
import type { Handler, HandlerEvent } from "@netlify/functions";

// Define the shape of the user record from your Supabase 'users' table
interface SupabaseUser {
    id: string; // The primary key 'id' in your table
    firebase_uid: string; // The user's UID from Firebase Auth
    is_2fa_enabled: boolean;
    backup_codes: string[] | null; // Can be null from DB
    email: string;
}

const BREVO_TEMPLATE_ID = 3; // As specified in your setup

// --- HELPER FUNCTIONS ---
const sendResponse = (statusCode: number, body: object) => ({
  statusCode,
  headers: { 
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*", // Allow requests from any origin
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  },
  body: JSON.stringify(body),
});

const sendError = (statusCode: number, message: string) => sendResponse(statusCode, { success: false, message });

// --- SDK CLIENTS (declared globally, initialized in handler) ---
let supabase: SupabaseClient | null = null;

// --- NETLIFY FUNCTION HANDLER ---
export const handler: Handler = async (event: HandlerEvent) => {
  console.log("--- 2FA Magic Link Function Invoked ---");

  if (event.httpMethod === 'OPTIONS') {
    return sendResponse(204, {});
  }
  
  if (event.httpMethod !== 'POST') {
    return sendError(405, 'Method Not Allowed');
  }

  // --- CONFIGURATION CHECK ---
  const requiredEnvVars = [
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
    'BREVO_API_KEY',
    'FIREBASE_ADMIN_CONFIG',
    // 'APP_URL', // No longer needed, will be hardcoded
  ];
  const missingVars = requiredEnvVars.filter(v => !process.env[v]);

  if (missingVars.length > 0) {
    const errorMessage = `Configuration error: The following required environment variables are missing on the server: ${missingVars.join(', ')}. Please add them in the Netlify UI.`;
    console.error(`[FATAL] ${errorMessage}`);
    return sendError(500, errorMessage);
  }
  
  const {
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
    BREVO_API_KEY,
    FIREBASE_ADMIN_CONFIG,
    // APP_URL, // No longer used from env
  } = process.env;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    console.error("[TIMEOUT] Function execution timed out internally after 9 seconds.");
    controller.abort();
  }, 9000);

  try {
    // --- ROBUST INITIALIZATION ---
    if (!admin.apps.length) {
      const serviceAccount = JSON.parse(FIREBASE_ADMIN_CONFIG!);
      admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
      console.log("[INIT] Firebase Admin SDK initialized.");
    }
    if (!supabase) {
        supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);
        console.log("[INIT] Supabase client initialized.");
    }

    // --- Parse Request Body ---
    const { email, backupCode } = JSON.parse(event.body || '{}');
    if (!email || !backupCode) {
      return sendError(400, 'Email and backupCode are required.');
    }

    // --- Fetch User from Supabase ---
    console.log(`[DB] Fetching user: ${email}`);
    const { data: user, error: fetchError } = await supabase
      .from('users')
      .select('id, firebase_uid, is_2fa_enabled, backup_codes, email')
      .eq('email', email)
      .abortSignal(controller.signal)
      .single();

    if (fetchError) throw fetchError;
    if (!user) return sendError(404, 'User not found.');
    console.log(`[DB] Found user: ${user.id}`);

    // --- Verify 2FA Status and Code ---
    if (!user.is_2fa_enabled) {
      return sendError(400, 'Two-factor authentication is not enabled for this account.');
    }

    const codes = user.backup_codes || [];
    if (!codes.includes(backupCode.trim())) {
      return sendError(401, 'Invalid backup code.');
    }

    // --- Backup Code Invalidation (Disabled by user request for reuse) ---
    /*
    const updatedCodes = codes.filter(c => c !== backupCode.trim());
    console.log(`[DB] Updating backup codes for user: ${user.id}`);
    const { error: updateError } = await supabase
        .from('users')
        .update({ backup_codes: updatedCodes })
        .eq('id', user.id)
        .abortSignal(controller.signal);

    if (updateError) throw updateError;
    console.log('[DB] Backup codes updated.');
    */
    console.log('[DB] Backup code validation successful. Code reuse is enabled.');

    // --- Generate Firebase Custom Token ---
    console.log(`[FIREBASE] Generating custom token for UID: ${user.firebase_uid}`);
    const customToken = await admin.auth().createCustomToken(user.firebase_uid);
    console.log("[FIREBASE] Token generated.");

    // --- Send Email via Brevo ---
    // Hardcode the correct app URL to fix magic link domain issue.
    const CORRECT_APP_URL = 'https://writeupportalos.netlify.app';
    const magicLink = `${CORRECT_APP_URL}/#/auth/verify-link?token=${customToken}`;
    const brevoPayload = {
      to: [{ email: user.email }],
      templateId: BREVO_TEMPLATE_ID,
      params: { magic_link: magicLink },
    };

    console.log("[BREVO] Sending email via API...");
    const brevoResponse = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': BREVO_API_KEY!, 'Content-Type': 'application/json' },
      body: JSON.stringify(brevoPayload),
      signal: controller.signal,
    });

    if (!brevoResponse.ok) {
      const errorBody = await brevoResponse.text();
      console.error(`[BREVO] API error (${brevoResponse.status}):`, errorBody);
      throw new Error('Failed to send login email.');
    }
    
    console.log(`[BREVO] Successfully queued email to ${user.email}`);
    
    // --- Success ---
    console.log("--- Function execution completed successfully. ---");
    return sendResponse(200, { success: true, message: 'Verification link sent.' });

  } catch (error: any) {
    // --- Top-level Error Handler ---
    if (error.name === 'AbortError') {
      console.error("[ABORT] Operation aborted due to internal timeout.");
      return sendError(504, 'The server took too long to respond. Please try again.');
    }
    console.error('[FATAL] Unhandled error in function handler:', error.message);
    return sendError(500, error.message || 'An internal server error occurred.');
  } finally {
    clearTimeout(timeoutId);
  }
};