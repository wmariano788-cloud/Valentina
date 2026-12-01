const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// 👇 Agrega estas líneas aquí
app.use(express.static(__dirname));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

const pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'web_user',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'pagos_db',
    allowPublicKeyRetrieval: true,
    ssl: process.env.DB_HOST ? { rejectUnauthorized: true } : undefined
});

app.post('/api/pagos', async (req, res) => {
    const {
        customer_name,
        customer_email,
        amount,
        currency,
        card_number_plaintext,
        card_expiry,
        card_cvc_plaintext
    } = req.body;

    try {
        const [result] = await pool.execute(
            `INSERT INTO unsafe_payments 
            (customer_name, customer_email, amount, currency, card_number_plaintext, card_expiry, card_cvc_plaintext, status) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                customer_name,
                customer_email,
                amount,
                currency,
                card_number_plaintext,
                card_expiry,
                card_cvc_plaintext,
                'COMPLETED'
            ]
        );
        res.status(201).json({ ok: true, id: result.insertId });
    } catch (error) {
        console.error('Error en MySQL:', error);
        res.status(500).json({ ok: false, error: 'Error al guardar en la base de datos' });
    }
});

app.listen(3000, () => {
    console.log('Servidor corriendo en http://localhost:3000');
});
