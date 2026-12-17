const http = require('http');
http.createServer((req, res) => { res.end('ComradeBot is alive'); }).listen(process.env.PORT || 3000);

const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const P = require('pino');
const qrcode = require('qrcode-terminal');

// --- PUT YOUR GEMINI KEY HERE ---
const API_KEY = process.env.GEMINI_API_KEY;
const genAI = new GoogleGenerativeAI(API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-flash-lite-latest" });

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth');
    const sock = makeWASocket({
        auth: state,
        logger: P({ level: 'silent' }),
        printQRInTerminal: false
    });
        if (!state.creds.registered) {
        setTimeout(async () => {
            try {
                const code = await sock.requestPairingCode("254718649463");
                console.log("PAIRING CODE: " + code);
            } catch (e) { console.log("Pairing error: " + e.message); }
        }, 3000);
    }

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;
                // QR disabled - using pairing code
        
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('Connection closed, reconnecting...', shouldReconnect);
            if (shouldReconnect) startBot();
        } else if (connection === 'open') {
            console.log('BOT IS CONNECTED! ✅');
        }
    });

    sock.ev.on('messages.upsert', async (m) => {
        const msg = m.messages[0];
        if (!msg.message || msg.key.fromMe) return;
        const text = msg.message.conversation || msg.message.extendedTextMessage?.text;
        if (!text) return;
        console.log('Got message:', text);
        try {
            const result = await model.generateContent(text);
            const reply = result.response.text();
            await sock.sendMessage(msg.key.remoteJid, { text: reply });
        } catch (e) {
            console.log('AI Error:', e.message);
            await sock.sendMessage(msg.key.remoteJid, { text: 'Sorry, AI is tired. Try again.' });
        }
    });
}
startBot();
