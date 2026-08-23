const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const express = require('express');
const cors = require('cors');
const multer = require('multer');

const app = express();
const port = process.env.PORT || 3000;
const rootDir = path.join(__dirname, '..');
const dataDir = path.join(rootDir, 'data');
const uploadDir = path.join(rootDir, 'uploads');
const centralEmail = process.env.CENTRAL_EMAIL || 'primetech1011@gmail.com';
const centralPassword = process.env.CENTRAL_PASSWORD || 'Techh2022@';
const sessions = new Set();

fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadDir, { recursive: true });

const dataFile = path.join(dataDir, 'appointments.json');
let appointments = fs.existsSync(dataFile) ? JSON.parse(fs.readFileSync(dataFile, 'utf8')) : [];
function saveAppointments() { fs.writeFileSync(dataFile, JSON.stringify(appointments, null, 2)); }

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (_request, file, callback) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    callback(null, `${Date.now()}-${safeName}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }
});

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(rootDir, 'public')));
app.use('/uploads', express.static(uploadDir));

function isValidCredential(value, expected) {
  const received = Buffer.from(String(value || ''));
  const target = Buffer.from(expected);
  return received.length === target.length && crypto.timingSafeEqual(received, target);
}

function requireCentralAccess(request, response, next) {
  const token = request.headers.authorization?.replace('Bearer ', '');
  if (!token || !sessions.has(token)) return response.status(401).json({ error: 'Acesso não autorizado.' });
  next();
}

app.post('/api/auth/login', (request, response) => {
  const { email, password } = request.body;
  if (!isValidCredential(email, centralEmail) || !isValidCredential(password, centralPassword)) {
    return response.status(401).json({ error: 'E-mail ou senha incorretos.' });
  }

  const token = crypto.randomBytes(32).toString('hex');
  sessions.add(token);
  response.json({ token });
});

app.post('/api/auth/logout', requireCentralAccess, (request, response) => {
  const token = request.headers.authorization?.replace('Bearer ', '');
  sessions.delete(token);
  response.status(204).end();
});

const appointmentFields = ['name', 'service', 'date', 'time'];

app.get('/api/appointments', requireCentralAccess, (_request, response) => {
  response.json([...appointments].sort((first, second) => `${first.date} ${first.time}`.localeCompare(`${second.date} ${second.time}`)));
});

app.post('/api/appointments', upload.single('file'), (request, response) => {
  const values = request.body;
  const missingField = appointmentFields.find((field) => !String(values[field] || '').trim());

  if (missingField) {
    if (request.file) fs.unlinkSync(request.file.path);
    return response.status(400).json({ error: `O campo ${missingField} e obrigatorio.` });
  }

  const appointment = {
    id: Date.now(),
    name: values.name.trim(),
    phone: (values.phone || '').trim(),
    service: values.service.trim(),
    date: values.date.trim(),
    time: values.time.trim(),
    notes: (values.notes || '').trim(),
    fileName: request.file ? request.file.originalname : null,
    file_name: request.file ? request.file.originalname : null,
    file_path: request.file ? `/uploads/${request.file.filename}` : null,
    status: 'pending',
    created_at: new Date().toISOString()
  };
  appointments.push(appointment);
  saveAppointments();
  response.status(201).json(appointment);
});

app.patch('/api/appointments/:id/status', requireCentralAccess, (request, response) => {
  const allowedStatuses = ['pending', 'confirmed', 'completed', 'cancelled'];
  const { status } = request.body;

  if (!allowedStatuses.includes(status)) {
    return response.status(400).json({ error: 'Status invalido.' });
  }

  const appointment = appointments.find((item) => String(item.id) === request.params.id);
  if (!appointment) return response.status(404).json({ error: 'Agendamento nao encontrado.' });
  appointment.status = status;
  saveAppointments();
  response.json(appointment);
});

app.delete('/api/appointments/:id', requireCentralAccess, (request, response) => {
  const appointment = appointments.find((item) => String(item.id) === request.params.id);
  if (!appointment) return response.status(404).json({ error: 'Agendamento nao encontrado.' });

  appointments = appointments.filter((item) => String(item.id) !== request.params.id);
  saveAppointments();
  if (appointment.file_path) {
    const storedFile = path.join(rootDir, appointment.file_path.replace(/^\//, ''));
    if (fs.existsSync(storedFile)) fs.unlinkSync(storedFile);
  }
  response.status(204).end();
});

app.use((error, _request, response, _next) => {
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    return response.status(413).json({ error: 'O arquivo deve ter no maximo 10 MB.' });
  }
  console.error(error);
  response.status(500).json({ error: 'Ocorreu um erro interno no servidor.' });
});

app.listen(port, () => {
  console.log(`Tech Prime rodando em http://localhost:${port}`);
});
