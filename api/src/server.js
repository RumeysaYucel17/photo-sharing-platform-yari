import { config } from './config.js';
import app from './app.js';

app.listen(config.port, () => {
  console.log(`API hazır: http://localhost:${config.port}  (depolama: ${config.storage.driver}, ödeme: ${config.payments.provider})`);
});
