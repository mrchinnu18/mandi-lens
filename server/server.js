import app from './app.js';

const PORT = Number(process.env.PORT) || 5001;

app.listen(PORT, () => {
  console.log(`[MandiLens Server] Running on http://localhost:${PORT}`);
});
