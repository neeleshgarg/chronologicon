require('dotenv').config();

const express = require('express');
const eventRoutes = require('./routes/events');
const insightRoutes = require('./routes/insights');
const db = require('./config/database');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Routes
app.use('/api/events', eventRoutes);
app.use('/api', insightRoutes);

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`Chronologicon Engine running on port ${PORT}`);
});

module.exports = app;
