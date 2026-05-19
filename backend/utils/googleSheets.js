const { google } = require('googleapis');
const path = require('path');

const CREDENTIALS_PATH = path.join(__dirname, '../config/google-credentials.json');

const getSheetClient = async () => {
  const sheetId = process.env.GOOGLE_SHEET_ID; // lu à chaque appel, pas au démarrage
  if (!sheetId) {
    console.warn('[Sheets] ⚠️ GOOGLE_SHEET_ID non défini dans .env');
    return null;
  }
  try {
    const auth = new google.auth.GoogleAuth({
      keyFile: CREDENTIALS_PATH,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    const client = await auth.getClient();
    return { sheets: google.sheets({ version: 'v4', auth: client }), sheetId };
  } catch (err) {
    console.warn('[Sheets] ⚠️ Connexion Google Sheets échouée:', err.message);
    return null;
  }
};

/**
 * Ajoute une ligne de log dans le Google Sheet
 * Colonnes: Date | Événement | Destinataire | Sujet | Statut
 */
const logToSheet = async (event, recipient, subject, status = 'envoyé') => {
  const result = await getSheetClient();
  if (!result) return;

  const { sheets, sheetId } = result;

  // Essaie d'abord "Feuille 1" (FR), puis "Sheet1" (EN)
  const ranges = ['Feuille 1!A:E', 'Sheet1!A:E'];

  for (const range of ranges) {
    try {
      await sheets.spreadsheets.values.append({
        spreadsheetId: sheetId,
        range,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: [[
            new Date().toLocaleString('fr-FR'),
            event,
            recipient,
            subject,
            status,
          ]],
        },
      });
      console.log(`[Sheets] ✅ Log ajouté (${range}): ${event} → ${recipient}`);
      return; // succès → on sort
    } catch (err) {
      if (range === ranges[ranges.length - 1]) {
        console.warn(`[Sheets] ⚠️ Échec log sheet: ${err.message}`);
      }
      // sinon essaie le range suivant
    }
  }
};

module.exports = { logToSheet };
