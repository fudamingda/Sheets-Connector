require('dotenv').config();
const express = require('express');
const path = require('path');
const { google } = require('googleapis');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware for parsing JSON requests
app.use(express.json());

// Serve static frontend files from 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Initialize Google Auth
const auth = new google.auth.GoogleAuth({
  keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
  scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});
const sheets = google.sheets({ version: 'v4', auth });

// Initialize Nodemailer transporter
const emailUser = process.env.EMAIL_USER;
const emailPass = (process.env.EMAIL_PASS || '').replace(/\s+/g, '');
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: emailUser,
    pass: emailPass,
  },
});

// Helper: Convert column index (0-based) to letter (e.g. 0 -> A, 1 -> B, 26 -> AA)
function getColLetter(index) {
  let temp;
  let letter = '';
  while (index >= 0) {
    temp = index % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    index = Math.floor(index / 26) - 1;
  }
  return letter;
}

// Helper: Get the title of the first worksheet dynamically
async function getFirstSheetName(sheets, spreadsheetId) {
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  if (meta.data.sheets && meta.data.sheets.length > 0) {
    return meta.data.sheets[0].properties.title;
  }
  throw new Error('No sheets found in the spreadsheet.');
}

// Health Check API
app.get('/health', (req, res) => {
  res.json({ ok: true });
});

// GET /api/preview - Preview spreadsheet data
app.get('/api/preview', async (req, res) => {
  try {
    const spreadsheetId = process.env.SPREADSHEET_ID;
    if (!spreadsheetId) {
      return res.status(500).json({ error: '無法從 Google 試算表讀取資料' });
    }

    const sheetName = await getFirstSheetName(sheets, spreadsheetId);
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetName}!A:Z`,
    });

    const rows = response.data.values;
    if (!rows || rows.length === 0) {
      return res.json({ headers: [], data: [] });
    }

    const headers = rows[0];
    const data = [];

    // Map each data row (starting from index 1) to an object keyed by header
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const obj = { _rowIndex: i + 1 }; // Header is row 1, data starts at row 2
      headers.forEach((header, index) => {
        obj[header] = row[index] !== undefined ? row[index] : '';
      });
      data.push(obj);
    }

    res.json({ headers, data });
  } catch (error) {
    console.error('Preview error details:', error);
    res.status(500).json({ error: '無法從 Google 試算表讀取資料' });
  }
});

// POST /api/execute - Send email alerts and update Sheet row status
app.post('/api/execute', async (req, res) => {
  try {
    const spreadsheetId = process.env.SPREADSHEET_ID;
    if (!spreadsheetId) {
      return res.status(500).json({ error: '執行任務失敗' });
    }

    const sheetName = await getFirstSheetName(sheets, spreadsheetId);
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetName}!A:Z`,
    });

    const rows = response.data.values;
    if (!rows || rows.length === 0) {
      return res.json({ message: '執行完成', processed: 0 });
    }

    const headers = rows[0];
    const nameColIndex = headers.indexOf('姓名');
    const emailColIndex = headers.indexOf('Email');
    const autoReplyColIndex = headers.indexOf('是否自動回覆');
    const timestampColIndex = headers.indexOf('時間戳記');

    // Validate that the required columns are present in the headers
    if (nameColIndex === -1 || emailColIndex === -1 || autoReplyColIndex === -1) {
      return res.status(400).json({
        error: '找不到必要的欄位 (姓名, Email, 是否自動回覆)',
      });
    }

    let processedCount = 0;

    // Loop through the data rows (starting from index 1)
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      const autoReplyVal = row[autoReplyColIndex] ? String(row[autoReplyColIndex]).trim().toUpperCase() : '';

      // Only process when '是否自動回覆' is not 'Y' (e.g. empty, 'N', etc.)
      if (autoReplyVal !== 'Y') {
        const name = row[nameColIndex] ? String(row[nameColIndex]).trim() : '';
        const email = row[emailColIndex] ? String(row[emailColIndex]).trim() : '';

        // Only send if both name and email are present
        if (name && email) {
          const emailText = `Hi ${name},

感謝您喜歡我們的某項產品！我們很高興能為您服務。

Best regards,
Yanwun`;

          // 1. Send the email via Nodemailer
          await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to: email,
            subject: '感謝您喜愛我們的產品！',
            text: emailText,
          });

          // 2. Prepare status updates for both '是否自動回覆' and '時間戳記'
          const rowIndex = i + 1; // 1-based index (Header is row 1)
          const dataUpdates = [
            {
              range: `${sheetName}!${getColLetter(autoReplyColIndex)}${rowIndex}`,
              values: [['Y']],
            }
          ];

          if (timestampColIndex !== -1) {
            // Generate standard localized timestamp formatted: YYYY/MM/DD A hh:mm:ss
            const formattedTime = new Date().toLocaleString('zh-TW', { hour12: true });
            dataUpdates.push({
              range: `${sheetName}!${getColLetter(timestampColIndex)}${rowIndex}`,
              values: [[formattedTime]],
            });
          }

          // Write updates to Google Sheets in a single batch call
          await sheets.spreadsheets.values.batchUpdate({
            spreadsheetId,
            requestBody: {
              valueInputOption: 'RAW',
              data: dataUpdates,
            },
          });

          processedCount++;
        }
      }
    }

    res.json({ message: '執行完成', processed: processedCount });
  } catch (error) {
    console.error('Execution error details:', error);
    res.status(500).json({ error: '執行任務失敗' });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`==================================================`);
  console.log(`🚀 Server is running on: http://localhost:${PORT}`);
  console.log(`💚 Health Check endpoint: http://localhost:${PORT}/health`);
  console.log(`==================================================`);
});
