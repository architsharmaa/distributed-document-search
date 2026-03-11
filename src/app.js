const express = require('express');
const morgan = require('morgan');
const cors = require('cors');

const app = express();

app.use(express.json({ limit: '10mb' }));
app.use(cors());
app.use(morgan('dev'));

// Mount specific routes
app.use('/', require('./routes/index'));

app.use((err, req, res, next) => {
    console.error('Express Error Handler caught:', err);
    res.status(500).json({ error: 'Internal Server Error' });
});

module.exports = app;
