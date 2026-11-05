import { WorkerMailer } from "worker-mailer";

interface ServiceAccountCredentials {
	client_email: string;
	private_key: string;
}

interface ValueRange {
	range: string;
	values: string[][];
}

function base64UrlEncode(input: string | ArrayBuffer): string {
	let bytes: Uint8Array;
	if (typeof input === "string") {
		bytes = new TextEncoder().encode(input);
	} else {
		bytes = new Uint8Array(input);
	}
	let binary = "";
	for (let i = 0; i < bytes.byteLength; i++) {
		binary += String.fromCharCode(bytes[i]);
	}
	return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
	const cleanPem = pem
		.replace(/-----BEGIN PRIVATE KEY-----/g, "")
		.replace(/-----END PRIVATE KEY-----/g, "")
		.replace(/\\n/g, "")
		.replace(/\s+/g, "");
	const binary = atob(cleanPem);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes.buffer;
}

function parseServiceAccount(rawJson: string): ServiceAccountCredentials {
	let parsed: ServiceAccountCredentials;
	try {
		parsed = JSON.parse(rawJson);
	} catch {
		// Fallback if the user base64-encoded the JSON string
		const decoded = atob(rawJson.trim());
		parsed = JSON.parse(decoded);
	}
	if (!parsed.client_email || !parsed.private_key) {
		throw new Error("GOOGLE_CREDENTIALS_JSON 缺少 client_email 或 private_key");
	}
	return parsed;
}

async function getGoogleAccessToken(credentialsJson: string): Promise<string> {
	const creds = parseServiceAccount(credentialsJson);
	const now = Math.floor(Date.now() / 1000);

	const header = {
		alg: "RS256",
		typ: "JWT",
	};

	const payload = {
		iss: creds.client_email,
		scope: "https://www.googleapis.com/auth/spreadsheets",
		aud: "https://oauth2.googleapis.com/token",
		exp: now + 3600,
		iat: now,
	};

	const unsignedToken = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(
		JSON.stringify(payload)
	)}`;

	const keyBuffer = pemToArrayBuffer(creds.private_key);
	const cryptoKey = await crypto.subtle.importKey(
		"pkcs8",
		keyBuffer,
		{
			name: "RSASSA-PKCS1-v1_5",
			hash: "SHA-256",
		},
		false,
		["sign"]
	);

	const signatureBuffer = await crypto.subtle.sign(
		"RSASSA-PKCS1-v1_5",
		cryptoKey,
		new TextEncoder().encode(unsignedToken)
	);

	const jwt = `${unsignedToken}.${base64UrlEncode(signatureBuffer)}`;

	const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
		method: "POST",
		headers: {
			"Content-Type": "application/x-www-form-urlencoded",
		},
		body: new URLSearchParams({
			grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
			assertion: jwt,
		}),
	});

	if (!tokenResponse.ok) {
		const errText = await tokenResponse.text();
		throw new Error(`Google OAuth Token 取得失敗: ${errText}`);
	}

	const tokenData = (await tokenResponse.json()) as { access_token: string };
	return tokenData.access_token;
}

async function getFirstSheetName(spreadsheetId: string, accessToken: string): Promise<string> {
	const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
		spreadsheetId
	)}?fields=sheets.properties.title`;

	const res = await fetch(url, {
		headers: {
			Authorization: `Bearer ${accessToken}`,
		},
	});

	if (!res.ok) {
		const errText = await res.text();
		throw new Error(`讀取試算表資訊失敗: ${errText}`);
	}

	const data = (await res.json()) as {
		sheets?: Array<{ properties?: { title?: string } }>;
	};
	const title = data.sheets?.[0]?.properties?.title;
	if (!title) {
		throw new Error("找不到工作表分頁名稱");
	}
	return title;
}

async function getSheetValues(
	spreadsheetId: string,
	range: string,
	accessToken: string
): Promise<string[][]> {
	const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
		spreadsheetId
	)}/values/${encodeURIComponent(range)}`;

	const res = await fetch(url, {
		headers: {
			Authorization: `Bearer ${accessToken}`,
		},
	});

	if (!res.ok) {
		const errText = await res.text();
		throw new Error(`讀取試算表資料失敗: ${errText}`);
	}

	const data = (await res.json()) as { values?: string[][] };
	return data.values || [];
}

async function batchUpdateSheetValues(
	spreadsheetId: string,
	dataUpdates: ValueRange[],
	accessToken: string
): Promise<void> {
	const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
		spreadsheetId
	)}/values:batchUpdate`;

	const res = await fetch(url, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${accessToken}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			valueInputOption: "RAW",
			data: dataUpdates,
		}),
	});

	if (!res.ok) {
		const errText = await res.text();
		throw new Error(`批次更新試算表儲存格失敗: ${errText}`);
	}
}

function getColumnLetter(columnIndex: number): string {
	let temp: number;
	let letter = "";
	while (columnIndex > 0) {
		temp = (columnIndex - 1) % 26;
		letter = String.fromCharCode(temp + 65) + letter;
		columnIndex = (columnIndex - temp - 1) / 26;
	}
	return letter;
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);

		// Health Check API
		if (url.pathname === "/health" && request.method === "GET") {
			return Response.json({ ok: true });
		}

		// API: Preview Data
		if (url.pathname === "/api/preview" && request.method === "GET") {
			try {
				if (!env.SPREADSHEET_ID || !env.GOOGLE_CREDENTIALS_JSON) {
					return Response.json(
						{ error: "尚未設定 SPREADSHEET_ID 或 GOOGLE_CREDENTIALS_JSON 環境變數" },
						{ status: 500 }
					);
				}

				const accessToken = await getGoogleAccessToken(env.GOOGLE_CREDENTIALS_JSON);
				const sheetName = await getFirstSheetName(env.SPREADSHEET_ID, accessToken);
				const rows = await getSheetValues(
					env.SPREADSHEET_ID,
					`${sheetName}!A:Z`,
					accessToken
				);

				if (!rows || rows.length === 0) {
					return Response.json({ headers: [], data: [] });
				}

				const headers = rows[0];
				const data = rows.slice(1).map((row, index) => {
					const obj: Record<string, string | number> = { _rowIndex: index + 2 };
					headers.forEach((header, i) => {
						obj[header] = row[i] !== undefined ? row[i] : "";
					});
					return obj;
				});

				return Response.json({ headers, data });
			} catch (error) {
				console.error("Preview error details:", error);
				return Response.json(
					{ error: "無法從 Google 試算表讀取資料" },
					{ status: 500 }
				);
			}
		}

		// API: Execute Auto-Reply
		if (url.pathname === "/api/execute" && request.method === "POST") {
			try {
				if (
					!env.SPREADSHEET_ID ||
					!env.GOOGLE_CREDENTIALS_JSON ||
					!env.EMAIL_USER ||
					!env.EMAIL_PASS
				) {
					return Response.json(
						{ error: "尚未完整設定環境變數 (SPREADSHEET_ID, GOOGLE_CREDENTIALS_JSON, EMAIL_USER, EMAIL_PASS)" },
						{ status: 500 }
					);
				}

				const accessToken = await getGoogleAccessToken(env.GOOGLE_CREDENTIALS_JSON);
				const sheetName = await getFirstSheetName(env.SPREADSHEET_ID, accessToken);
				const rows = await getSheetValues(
					env.SPREADSHEET_ID,
					`${sheetName}!A:Z`,
					accessToken
				);

				if (!rows || rows.length === 0) {
					return Response.json({ message: "執行完成", processed: 0 });
				}

				const headers = rows[0];
				const nameColIndex = headers.indexOf("姓名");
				const emailColIndex = headers.indexOf("Email");
				const autoReplyColIndex = headers.indexOf("是否自動回覆");
				const timestampColIndex = headers.indexOf("時間戳記");

				if (nameColIndex === -1 || emailColIndex === -1 || autoReplyColIndex === -1) {
					return Response.json(
						{ error: "找不到必要的欄位 (姓名, Email, 是否自動回覆)" },
						{ status: 400 }
					);
				}

				const emailPass = env.EMAIL_PASS.replace(/\s+/g, "");
				let mailer: Awaited<ReturnType<typeof WorkerMailer.connect>> | null = null;
				let processedCount = 0;

				for (let i = 1; i < rows.length; i++) {
					const row = rows[i];
					const autoReplyVal = row[autoReplyColIndex]
						? String(row[autoReplyColIndex]).trim().toUpperCase()
						: "";

					// Process when '是否自動回覆' is not 'Y' (empty, 'N', etc.)
					if (autoReplyVal !== "Y") {
						const name = row[nameColIndex] ? String(row[nameColIndex]).trim() : "";
						const email = row[emailColIndex] ? String(row[emailColIndex]).trim() : "";

						if (name && email) {
							try {
								if (!mailer) {
									mailer = await WorkerMailer.connect({
										host: "smtp.gmail.com",
										port: 465,
										secure: true,
										authType: "login",
										credentials: {
											username: env.EMAIL_USER,
											password: emailPass,
										},
									});
								}

								const emailText = `Hi ${name},\n\n感謝您喜歡我們的某項產品！我們很高興能為您服務。\n\nBest regards,\nYanwun`;

								await mailer.send({
									from: { name: "Yanwun", email: env.EMAIL_USER },
									to: { name, email },
									subject: "感謝您喜愛我們的產品！",
									text: emailText,
								});

								console.log(`Email sent to ${email}`);

								const rowIndex = i + 1; // 1-based index (header is row 1)
								const dataUpdates: ValueRange[] = [
									{
										range: `${sheetName}!${getColumnLetter(autoReplyColIndex + 1)}${rowIndex}`,
										values: [["Y"]],
									},
								];

								if (timestampColIndex !== -1) {
									const formattedTime = new Date().toLocaleString("zh-TW", {
										timeZone: "Asia/Taipei",
										hour12: true,
									});
									dataUpdates.push({
										range: `${sheetName}!${getColumnLetter(timestampColIndex + 1)}${rowIndex}`,
										values: [[formattedTime]],
									});
								}

								// Write updates to Google Sheets in a batch call
								await batchUpdateSheetValues(
									env.SPREADSHEET_ID,
									dataUpdates,
									accessToken
								);

								processedCount++;
							} catch (emailError) {
								console.error(`Failed to send email to ${email}:`, emailError);
							}
						}
					}
				}

				return Response.json({ message: "執行完成", processed: processedCount });
			} catch (error) {
				console.error("Execution error details:", error);
				return Response.json({ error: "執行任務失敗" }, { status: 500 });
			}
		}

		return new Response("Not Found", { status: 404 });
	},
} satisfies ExportedHandler<Env>;
