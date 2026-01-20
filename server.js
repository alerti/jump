const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const fetch = require('node-fetch');
const path = require('path');

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());
app.use(express.static('public'));

// Initialize SQLite database
const db = new sqlite3.Database('./carbon.db', (err) => {
  if (err) {
    console.error('Error opening database:', err);
  } else {
    console.log('Connected to SQLite database');
    // Create table if it doesn't exist
    db.run(`CREATE TABLE IF NOT EXISTS carbon_lookups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      index_value INTEGER NOT NULL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
  }
});

// Mapping for carbon intensity
const intensityMap = {
  "very low": 10,
  "low": 25,
  "moderate": 50,
  "high": 75,
  "very high": 100
};

// API endpoint to lookup carbon intensity
app.post('/api/lookup', async (req, res) => {
  const { date } = req.body;

  try {
    // Call the Carbon Intensity API
    const response = await fetch(`https://api.carbonintensity.org.uk/intensity/${date}`);
    const data = await response.json();

    if (data.data && data.data.length > 0) {
      const intensity = data.data[0].intensity;
      const forecast = intensity.forecast;
      const index = intensity.index;

      // Map the index to integer
      const indexValue = intensityMap[index.toLowerCase()] || 50;

      // Save to database
      db.run(
        'INSERT INTO carbon_lookups (date, index_value) VALUES (?, ?)',
        [date, indexValue],
        function(err) {
          if (err) {
            console.error('Database error:', err);
            res.status(500).json({ error: 'Database error' });
          } else {
            res.json({
              date,
              index: index,
              indexValue: indexValue,
              forecast: forecast
            });
          }
        }
      );
    } else {
      res.status(404).json({ error: 'No data found for this date' });
    }
  } catch (error) {
    console.error('API error:', error);
    res.status(500).json({ error: 'Failed to fetch carbon intensity data' });
  }
});

// API endpoint to get history
app.get('/api/history', (req, res) => {
  db.all(
    'SELECT * FROM carbon_lookups ORDER BY timestamp DESC LIMIT 50',
    [],
    (err, rows) => {
      if (err) {
        console.error('Database error:', err);
        res.status(500).json({ error: 'Database error' });
      } else {
        res.json(rows);
      }
    }
  );
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
