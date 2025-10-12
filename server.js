require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const bcrypt = require('bcryptjs');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI;

let transporter;

// --- Cria o transporter antes de iniciar o servidor ---
async function initTransporter() {
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });
}

// --- Funções auxiliares ---
function genCode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// --- Schemas e Models ---
const PendingUserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  codeHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 }
});
PendingUserSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const UserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});

const PendingUser = mongoose.model('PendingUser', PendingUserSchema);
const User = mongoose.model('User', UserSchema);

// --- Rotas ---
app.post('/api/register', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password || password.length < 6) {
      return res.status(400).json({ error: 'Email e senha (>=6) são obrigatórios.' });
    }

    const existing = await User.findOne({ email });
    if (existing) return res.status(400).json({ error: 'Email já cadastrado.' });

    const code = genCode();
    const passwordHash = await bcrypt.hash(password, 10);
    const codeHash = await bcrypt.hash(code, 10);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await PendingUser.findOneAndUpdate(
      { email },
      { passwordHash, codeHash, expiresAt, attempts: 0 },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const info = await transporter.sendMail({
      from: `"Livrinho" <${process.env.EMAIL_USER}>`, // mesmo e-mail do login
      to: email,
      subject: 'Código de verificação',
      text: `Seu código de verificação é: ${code}. Ele expira em 10 minutos.`,
      html: ` <h1> Ola, obrigado por fazer parte de nossa comunidade </h1>' <p>Seu código de verificação é: <b>${code}</b></p>`
    });

    console.log('✅ Email enviado:', info.response);
    return res.json({ ok: true, message: 'Código enviado para o email.' });

  } catch (err) {
    console.error('Erro ao enviar email:', err);
    return res.status(500).json({ error: 'Erro no servidor ao enviar email.' });
  }
});


// --- Rota de verificação do código ---
app.post('/api/verify', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const code = String(req.body.code || '');

    if (!email || !code) {
      return res.status(400).json({ error: 'Email e código são obrigatórios.' });
    }

    // Buscar usuário pendente
    const pending = await PendingUser.findOne({ email });
    if (!pending) {
      return res.status(400).json({ error: 'Nenhum código encontrado para este email.' });
    }

    // Verificar expiração
    if (pending.expiresAt < new Date()) {
      await PendingUser.deleteOne({ email });
      return res.status(400).json({ error: 'Código expirado. Registre-se novamente.' });
    }

    // Verificar código 
    const valid = await bcrypt.compare(code, pending.codeHash);
    if (!valid) {
      pending.attempts++;
      await pending.save();
      return res.status(400).json({ error: 'Código incorreto.' });
    }

    // Criar usuário definitivo
    const newUser = new User({
      email: pending.email,
      passwordHash: pending.passwordHash
    });
    await newUser.save();

    // Apagar o registro pendente
    await PendingUser.deleteOne({ email });

    return res.json({ ok: true, message: 'Conta verificada e criada com sucesso!' });

  } catch (err) {
    console.error('Erro na verificação:', err);
    return res.status(500).json({ error: 'Erro no servidor ao verificar código.' });
  }
});


// --- Inicialização ---
(async () => {
  try {
    transporter = await initTransporter();
    console.log('📬 Transporter criado com sucesso!');

    await mongoose.connect(MONGO_URI);
    console.log('✅ Mongo conectado');

    app.listen(PORT, () => console.log(`🚀 Server rodando em http://localhost:${PORT}`));
  } catch (err) {
    console.error('Erro ao iniciar servidor:', err);
    process.exit(1);
  }
})();
